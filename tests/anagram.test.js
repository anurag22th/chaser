const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { sanitize, buildIndex, findAnagrams } = require("../anagram.js");

const words = fs
  .readFileSync(path.join(__dirname, "..", "data", "words.txt"), "utf8")
  .split("\n")
  .filter(Boolean);
const index = buildIndex(words);
const dictionary = new Set(words);
const letters = (s) => s.replace(/ /g, "").split("").sort().join("");

function check(input, results) {
  assert.ok(results.length <= 6);
  assert.strictEqual(new Set(results.map((r) => r.split(" ").sort().join(" "))).size, results.length);
  for (const result of results) {
    const parts = result.split(" ");
    assert.ok(parts.length <= 5, result);
    assert.strictEqual(letters(result), letters(sanitize(input)), result);
    for (const part of parts) assert.ok(dictionary.has(part), part);
    assert.notStrictEqual(result, sanitize(input).trim());
  }
}

test("single-word anagrams come first and are real words", () => {
  const { results } = findAnagrams(index, "earth");
  check("earth", results);
  assert.deepStrictEqual(results.sort(), ["hater", "heart"]);
});

test("phrases use as few familiar words as possible", () => {
  assert.strictEqual(letters("rancor urge"), letters(sanitize("Roger Carun")));
  const { results } = findAnagrams(index, "Roger Carun");
  assert.strictEqual(results.length, 6);
  check("Roger Carun", results);
  const sizes = results.map((r) => r.split(" ").length);
  assert.strictEqual(sizes[0], 2);
  assert.deepStrictEqual(sizes, sizes.slice().sort());
  assert.ok(results.includes("rancor urge"));
  for (const r of results) assert.ok(!r.split(" ").includes("roger"));
  for (const junk of ["gor", "ern", "curr", "gane", "cor"]) assert.ok(!dictionary.has(junk), junk);
});

test("typed words are reused only when nothing else exists", () => {
  const small = buildIndex(["dog", "cat", "god"]);
  assert.deepStrictEqual(findAnagrams(small, "dog cat").results.map((r) => r.split(" ").sort().join(" ")).sort(), ["cat dog", "cat god"]);
  const only = buildIndex(["dog", "cat"]);
  assert.deepStrictEqual(findAnagrams(only, "dog cat").results, ["cat dog"]);
  const fresh = buildIndex(["dog", "cat", "cod", "tag"]);
  assert.deepStrictEqual(findAnagrams(fresh, "dog cat").results.map(letters), [letters("cod tag")]);
  assert.deepStrictEqual(findAnagrams(only, "dog").results, []);
});

test("long input stays within the limits and the time budget", () => {
  const input = "extraordinary mechanical clock";
  const start = Date.now();
  const { results } = findAnagrams(index, input);
  assert.ok(Date.now() - start < 5000);
  check(input, results);
  assert.strictEqual(results.length, 6);
});

test("impossible input returns nothing", () => {
  assert.deepStrictEqual(findAnagrams(index, "qqq"), { results: [], timedOut: false });
});

test("blocked and odd short words are absent", () => {
  for (const w of ["fuck", "shit", "nigger", "faggot", "aa", "xu", "e"]) {
    assert.ok(!dictionary.has(w), w);
  }
  for (const w of ["a", "i", "of", "heart", "chaser", "search"]) assert.ok(dictionary.has(w), w);
});

test("sanitize blocks symbols, a sixth word and a 31st letter", () => {
  assert.strictEqual(sanitize("  Ab1!  cd"), "ab cd");
  assert.strictEqual(sanitize("a b c d e f"), "a b c d e ");
  assert.strictEqual(sanitize("a b c d e  fg"), "a b c d e ");
  assert.strictEqual(sanitize("a".repeat(40)).length, 30);
});
