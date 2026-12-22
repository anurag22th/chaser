"use strict";

const { sanitize, MAX_WORDS, MAX_LETTERS } = self.Anagram;
const form = document.getElementById("search");
const input = document.getElementById("words");
const button = form.querySelector("button");
const count = document.getElementById("count");
const message = document.getElementById("message");
const list = document.getElementById("results");

const MIN_SHIMMER_MS = 900;

// ---- Gold braid ----

// A looped military cord: loops swell towards the middle and settle into a
// straight tail at each side, finished with a small eyelet.
function braidPath(loops, tail) {
  const pull = 5.5; // forward travel per radian; less than `reach`, so it loops
  const reach = 15;
  const end = loops * Math.PI * 2 - Math.PI;
  const half = pull * end;
  const points = [];
  for (let i = 0; i <= loops * 80; i++) {
    const t = -end + (2 * end * i) / (loops * 80);
    const swell = Math.cos((t / end) * (Math.PI / 2)) ** 0.6;
    const x = pull * t - reach * swell * Math.sin(t);
    const y = -reach * swell * (Math.cos(t) + 1) * 0.8;
    points.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  const edge = half + tail;
  const eyelet = (x, dir) => `a5 5 0 1 ${dir} ${x} 0a5 5 0 1 ${dir} ${-x} 0`;
  return {
    d:
      `M${-edge} 0${eyelet(-10, 0)}L${points.join("L")}` +
      `L${edge} 0${eyelet(10, 1)}`,
    width: edge + 14,
  };
}

function drawBraids() {
  const ns = "http://www.w3.org/2000/svg";
  document.querySelectorAll("svg.braid").forEach((svg) => {
    const { d, width } = braidPath(Number(svg.dataset.loops), Number(svg.dataset.tail));
    svg.setAttribute("viewBox", `${-width} -30 ${width * 2} 38`);
    // Cord, the twist of its strands, and the glint that runs while searching.
    for (const layer of ["cord", "twist", "glint"]) {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("class", layer);
      path.setAttribute("pathLength", "1000");
      svg.append(path);
    }
  });
}

// ---- Input ----

function updateCount() {
  const words = input.value.split(" ").filter(Boolean).length;
  const letters = input.value.replace(/ /g, "").length;
  count.textContent = `${words}/${MAX_WORDS}`;
  count.title = `${letters} of ${MAX_LETTERS} letters`;
  count.classList.toggle("full", words === MAX_WORDS || letters === MAX_LETTERS);
}

// Refuse the whole keystroke if it would break a limit, so that typing in the
// middle of the text never pushes letters off the end.
let accepted = "";
input.addEventListener("input", () => {
  const raw = input.value;
  const caret = input.selectionStart;
  let clean = sanitize(raw);
  const typedOne = raw.length === accepted.length + 1;
  const kept = sanitize(raw.slice(0, caret));
  let position = kept.length;

  if (typedOne && clean.length <= accepted.length && clean !== raw) {
    position = caret - 1;
    clean = accepted;
  }
  if (clean !== raw) {
    input.value = clean;
    input.setSelectionRange(position, position);
  }
  accepted = clean;
  updateCount();
});

// ---- Search ----

const worker = new Worker("worker.js");
let ready = false;
let request = 0;
let startedAt = 0;

function showMessage(text) {
  message.textContent = text;
}

function finish() {
  document.body.classList.remove("searching");
  button.disabled = false;
}

// Each result is a button: clicking it copies the words.
async function copy(plate, text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    showMessage("Could not copy. Select the words and copy them by hand.");
    return;
  }
  showMessage(`Copied: ${text}`);
  list.querySelectorAll(".copied").forEach((other) => other.classList.remove("copied"));
  plate.classList.add("copied");
}

function render(results, timedOut) {
  list.replaceChildren(
    ...results.map((text) => {
      const item = document.createElement("li");
      const plate = document.createElement("button");
      const words = text.replace(/\bi\b/g, "I");
      plate.type = "button";
      plate.textContent = words;
      plate.title = "Click to copy";
      plate.addEventListener("click", () => copy(plate, words));
      item.append(plate);
      return item;
    })
  );
  if (results.length) showMessage("Click a result to copy it.");
  else if (timedOut) showMessage("That took too long. Try fewer letters.");
  else showMessage("No anagrams found.");
}

function fail() {
  ready = false;
  finish();
  button.disabled = true;
  showMessage("The word list could not be loaded. Please reload the page.");
}

worker.addEventListener("error", fail);
worker.addEventListener("message", ({ data }) => {
  if (data.type === "ready") {
    ready = true;
    button.disabled = false;
    showMessage("");
  } else if (data.type === "failed") {
    fail();
  } else if (data.id === request) {
    // Let the glint be seen even when the answer is instant.
    const wait = Math.max(0, MIN_SHIMMER_MS - (Date.now() - startedAt));
    setTimeout(() => {
      if (data.id !== request) return;
      render(data.results, data.timedOut);
      finish();
    }, wait);
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!ready || document.body.classList.contains("searching")) return;
  if (!input.value.trim()) {
    list.replaceChildren();
    showMessage("Type a word first.");
    return;
  }
  request++;
  startedAt = Date.now();
  list.replaceChildren();
  showMessage("Threading…");
  document.body.classList.add("searching");
  button.disabled = true;
  worker.postMessage({ id: request, text: input.value });
});

drawBraids();
updateCount();
