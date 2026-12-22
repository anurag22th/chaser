# Chaser

A one-page anagram finder in black and gold braid. Type up to 5 words (30 letters) and get up to 6 anagrams made of familiar words. One-word anagrams are shown first; phrases appear only when there are none. Everything runs in the browser.

"Chaser" is an anagram of "Search".

## Run locally

The page uses a web worker, so it needs a web server:

```
python -m http.server
```

Then open http://localhost:8000.

## Test

```
node --test tests/
```

## Rebuild the word list

```
pip install wordfreq
python tools/build_words.py
```

## Deploy

GitHub Pages serves the `main` branch from the repository root. Push to `main` to publish.

## Credits

- Word list: [ENABLE](https://github.com/dolph/dictionary) (public domain).
- Word familiarity: [wordfreq](https://github.com/rspeer/wordfreq) (data CC BY-SA 4.0).
- Blocklist: [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0), with additions.
- Font: [Cinzel](https://github.com/google/fonts/tree/main/ofl/cinzel) (SIL Open Font License, see `fonts/OFL.txt`).
