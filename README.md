# SomaForge

An original 3D block-building game for anatomy and physiology students. Students answer depth of knowledge (DOK) questions from Dr. Sharilyn Rennie's card banks to earn tissue blocks, then build body structures with them.

## What is in this folder

| File | What it does |
|------|--------------|
| `index.html` | The game page. Open this one. |
| `somaforge.js` | The built game engine (includes Three.js r170, MIT license). |
| `data/anatomy-cards.js` | 5,448 anatomy cards from `new-build-bio4-solano/bio004-card-bank.js`. |
| `data/physiology-cards.js` | 5,011 physiology cards from `human-physiology-Fa26/os/bio005-card-bank.js`. |
| `data/dok4-cards.js` | Empty DOK 4 file. Add verified items here and the DOK 4 tier turns on. |
| `src/` | Editable source (game logic, world, block textures, sounds, block list). |
| `card-audit-flags.csv` | 195 cards flagged for a human look (see below). |
| `compliance-notes.md` | WCAG 2.2 notes for this project. |

## How to publish

Push the whole folder (keep `data/` next to `index.html`) to any GitHub Pages repo. It works from a plain static host with no build step. Card files load only after a student picks a subject, so the first screen is fast.

To embed in Kajabi or Canvas, use an iframe with `id="somaforge"` and a height of at least 640px. The page posts `{ id: "somaforge", type: "iframe-height", height }` to the parent on load and resize.

## How play works

1. Student picks Anatomy or Physiology, and optionally a module or topic focus.
2. Press Q (or the Earn blocks button), choose DOK 1, 2, 3, or 4.
3. Correct answer: DOK 1 = 1 block, DOK 2 = 2, DOK 3 = 3 (20% chance one is rare), DOK 4 = 4 (one is always rare).
4. The blocks match the question's topic (bone topics give compact and spongy bone, heart topics give cardiac muscle, nervous system topics give nerve fiber and dendrite blocks, and so on).
5. Five correct in a row earns a bonus rare block. Missed questions come back for review after 3 more questions, then again after 10.
6. Build goals (skin layers, long bone, synovial joint, heart wall, peripheral nerve, spine segment, artery wall, external ear) check which tissues the student has placed and award rare blocks.
7. Clearing natural terrain gives nothing, so the only way to get blocks is to answer questions. Blocks a student placed go back to their inventory when cleared.

The world itself is layered like the body: epithelium on top, then dense connective tissue (dermis), adipose (hypodermis), skeletal muscle, and bone, with ivory bone peaks, hyaline cartilage caps, neuron trees, and a plasma sea.

## Card classification

* Subject: every anatomy card comes from the BIO 004 bank and every physiology card from the BIO 005 bank.
* DOK: the game uses the DOK tag already on each card (set during your Oct 2026 audits). Totals: Anatomy DOK 1 2,244, DOK 2 2,410, DOK 3 794. Physiology DOK 1 2,141, DOK 2 1,801, DOK 3 1,069. Neither bank has DOK 4 items.
* Structural check: all 10,459 cards have 4 options, a valid answer key, and an explanation. No em dashes were found.
* `card-audit-flags.csv` lists cards worth a second look. These are keyword flags, not errors, and all of these cards are still in the game:
  * 95 anatomy cards whose wording leans toward function (possible physiology content in BIO 004)
  * 61 physiology cards whose wording leans toward structure
  * 27 cards tagged DOK 1 whose stem reads like a scenario or comparison (possible DOK 2)
  * 12 duplicate question stems that appear under two topics

## Rebuilding after editing `src/`

```
npm install three@0.170.0 esbuild
npx esbuild src/game.js --bundle --minify --format=iife --target=es2020 --outfile=somaforge.js
```

## Privacy

No names, logins, or student data. Progress (world, inventory, stats) is saved only in the student's own browser with localStorage. Nothing is sent to any server.

Created by Dr. Sharilyn Rennie.
