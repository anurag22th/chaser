"use strict";

importScripts("anagram.js");

const loaded = fetch("data/words.txt")
  .then((response) => {
    if (!response.ok) throw new Error(response.status);
    return response.text();
  })
  .then((text) => self.Anagram.buildIndex(text.split("\n")));

loaded.then(
  () => self.postMessage({ type: "ready" }),
  () => self.postMessage({ type: "failed" })
);

self.addEventListener("message", async ({ data }) => {
  const index = await loaded;
  self.postMessage({ id: data.id, ...self.Anagram.findAnagrams(index, data.text) });
});
