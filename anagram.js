// Pure anagram search, shared by the page, the web worker and the tests.
(function (root) {
  "use strict";

  const MAX_WORDS = 5;
  const MAX_LETTERS = 30;
  const MAX_RESULTS = 6;
  const A = 97;

  // Keep only what may be typed: up to 5 words, up to 30 letters, a-z only.
  function sanitize(text) {
    const clean = text
      .normalize("NFD")
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .replace(/\s+/g, " ")
      .replace(/^ /, "");
    let out = "";
    let letters = 0;
    let words = 0;
    for (const ch of clean) {
      if (ch !== " ") {
        const startsWord = out === "" || out.endsWith(" ");
        if (letters >= MAX_LETTERS || (startsWord && words >= MAX_WORDS)) break;
        if (startsWord) words++;
        letters++;
      }
      out += ch;
    }
    return out;
  }

  function countLetters(word) {
    const counts = new Uint8Array(26);
    for (let i = 0; i < word.length; i++) counts[word.charCodeAt(i) - A]++;
    return counts;
  }

  // Group words that share the same letters.
  function buildIndex(words) {
    const groups = new Map();
    for (const word of words) {
      if (!word) continue;
      const key = word.split("").sort().join("");
      let group = groups.get(key);
      if (!group) {
        group = { counts: countLetters(word), length: word.length, words: [] };
        groups.set(key, group);
      }
      group.words.push(word);
    }
    return Array.from(groups.values());
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Collect distinct word sets that use every letter of `target` exactly once.
  function collect(index, target, excluded, options) {
    const { random, timeMs, poolLimit, maxWords, accept } = options;
    const total = target.reduce((a, b) => a + b, 0);

    const candidates = [];
    for (const group of index) {
      if (group.length > total) continue;
      if (!group.counts.every((n, i) => n <= target[i])) continue;
      const words = group.words.filter((w) => !excluded.has(w));
      if (words.length) {
        candidates.push({ counts: group.counts, length: group.length, words });
      }
    }

    const byLetter = Array.from({ length: 26 }, () => []);
    for (const c of candidates) {
      for (let i = 0; i < 26; i++) if (c.counts[i]) byLetter[i].push(c);
    }

    const remaining = Uint8Array.from(target);
    const chosen = [];
    const pool = new Map();
    let longest = 0;
    for (const c of candidates) longest = Math.max(longest, c.length);

    let deadline = 0;
    let steps = 0;
    let stopped = false;
    let found = 0;

    function add(words) {
      const key = words.slice().sort().join(" ");
      if (!pool.has(key) && accept(words)) pool.set(key, words.slice());
    }

    // Turn a set of letter groups into actual words, a few per solution.
    function expand() {
      found++;
      const combos = chosen.reduce((n, c) => n * c.words.length, 1);
      if (combos <= 12) {
        let lists = [[]];
        for (const c of chosen) {
          lists = lists.flatMap((l) => c.words.map((w) => l.concat(w)));
        }
        lists.forEach(add);
      } else {
        for (let i = 0; i < 12; i++) {
          add(chosen.map((c) => c.words[Math.floor(random() * c.words.length)]));
        }
      }
    }

    // `stopAfterOne` is used for random probes into very large search spaces.
    function search(left, stopAfterOne) {
      if (stopped) return;
      if (left === 0) {
        expand();
        if (pool.size >= poolLimit) stopped = true;
        return;
      }
      const slots = maxWords - chosen.length;
      if (slots === 0 || slots * longest < left) return;

      // The next word must use the hardest-to-place remaining letter.
      let pivot = -1;
      for (let i = 0; i < 26; i++) {
        if (remaining[i] && (pivot < 0 || byLetter[i].length < byLetter[pivot].length)) {
          pivot = i;
        }
      }

      const fits = [];
      for (const c of byLetter[pivot]) {
        if (c.length > left) continue;
        if (slots === 1 && c.length !== left) continue;
        let ok = true;
        for (let i = 0; i < 26; i++) {
          if (c.counts[i] > remaining[i]) {
            ok = false;
            break;
          }
        }
        if (ok) fits.push(c);
      }
      shuffle(fits, random);

      const before = found;
      for (const c of fits) {
        if ((++steps & 255) === 0 && Date.now() > deadline) stopped = true;
        if (stopped || (stopAfterOne && found > before)) return;
        for (let i = 0; i < 26; i++) remaining[i] -= c.counts[i];
        chosen.push(c);
        search(left - c.length, stopAfterOne);
        chosen.pop();
        for (let i = 0; i < 26; i++) remaining[i] += c.counts[i];
      }
    }

    // First try to list everything; short inputs finish here.
    const start = Date.now();
    deadline = start + timeMs * 0.3;
    search(total, false);
    let complete = !stopped;

    // Otherwise spend the rest of the time on random probes, for variety.
    if (stopped && pool.size < poolLimit) {
      deadline = start + timeMs;
      while (Date.now() < deadline && pool.size < poolLimit) {
        stopped = false;
        const before = found;
        search(total, true);
        if (!stopped && found === before) {
          complete = true; // searched the whole space and found nothing new
          break;
        }
      }
    }

    return { results: Array.from(pool.values()), complete };
  }

  function arrange(words, typed) {
    const ordered = words.slice().sort((a, b) => b.length - a.length);
    if (ordered.join(" ") === typed.join(" ")) ordered.reverse();
    return ordered.join(" ");
  }

  // One-word anagrams if there are any; otherwise phrases with as few words
  // as possible. `excluded` words are never used.
  function search(index, target, excluded, opts) {
    const results = [];
    let complete = true;
    const deadline = Date.now() + opts.timeMs;

    for (let n = 1; n <= MAX_WORDS && results.length < MAX_RESULTS; n++) {
      if (n === 2 && results.length) break; // single words were found
      const found = collect(index, target, excluded, {
        ...opts,
        timeMs: Math.max(50, (deadline - Date.now()) / 2),
        maxWords: n,
        accept: (words) => words.length === n && opts.accept(words),
      });
      complete = complete && found.complete;
      const picked = shuffle(found.results, opts.random);
      results.push(...picked.slice(0, MAX_RESULTS - results.length));
    }
    return { results, complete };
  }

  // Returns { results: [string], timedOut: boolean }.
  function findAnagrams(index, input, options) {
    const opts = Object.assign(
      { random: Math.random, timeMs: 2000, poolLimit: 3000 },
      options
    );
    const typed = sanitize(input).split(" ").filter(Boolean);
    if (!typed.length) return { results: [], timedOut: false };

    const target = countLetters(typed.join(""));
    const phrase = typed.join(" ");

    opts.accept = () => true;
    let found = search(index, target, new Set(typed), opts);

    // Nothing new: allow the typed words again, but never the same phrase.
    if (!found.results.length) {
      opts.accept = (words) =>
        words.length > 1
          ? new Set(words).size > 1 || words.join(" ") !== phrase
          : words[0] !== phrase;
      found = search(index, target, new Set(), opts);
    }

    return {
      results: found.results.map((words) => arrange(words, typed)),
      timedOut: !found.results.length && !found.complete,
    };
  }

  const api = {
    MAX_WORDS,
    MAX_LETTERS,
    MAX_RESULTS,
    sanitize,
    buildIndex,
    findAnagrams,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Anagram = api;
})(typeof self !== "undefined" ? self : this);
