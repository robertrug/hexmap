# hexmap

## Goal

This repository contains a generic, editable [hex map](https://en.wikipedia.org/wiki/Hex_map)
as the package `@robertrug/hexmap`, for React and Next.js. Players create
maps of any region, draw them themselves, and track their journey on them.

- **Everything on a map can be edited by the players, including the terrain:**
  plains, forest, hills, mountains, swamp, desert, lakes, seas, and rivers. They also
  add locations and move player icons.
- **Easy to edit for people and for AI agents.** Both use the same changes and the same
  checks. The interface for agents is described in `docs/agent-interface.md`.
- **A new map is blank.** There is no built-in region and no background picture.
- **Nothing here belongs to one game or campaign.** The first app to use the package is
  [pen-and-paper](https://github.com/robertrug/pen-and-paper/issues/109), but the
  package must work without it.

**Status:** the map, all tools and a public [sample](https://robertrug.github.io/hexmap/) work.
A version tag publishes the package. Open work is in the
[issues](https://github.com/robertrug/hexmap/issues). Read the issue before starting. `README.md`
describes the interface, and `docs/development.md` the commands and how to publish.

## What belongs here

| In this package | In the app that uses it |
| --- | --- |
| Drawing the map, all tools, undo and redo | Pages, menu, list of maps |
| Hex calculations | Accounts and access |
| Map format, checking and applying changes | Database, API, saving |
| Terrain symbols and marker icons | Its own locations and characters, translated texts |

The package makes no network requests and knows nothing about accounts, campaigns, or
databases. If a feature needs one of these, it belongs in the app.

## Technologies

| Area | Technology |
| --- | --- |
| Language | TypeScript in strict mode, no plain JavaScript |
| UI | React 19, as a peer dependency |
| Drawing | SVG, no canvas and no map library |
| Styles | Plain CSS with CSS variables. The app must not need Tailwind. |
| Sample | Small Next.js app (App Router) in `demo/`, exported as static files to GitHub Pages |
| Packages | pnpm |
| Tests | Node.js test runner with `tsx` for units, Playwright with axe for the browser, in Chromium and in WebKit for Safari and iPhones |
| Lint | oxlint |
| Checks | GitHub Actions: once for each version of the code, in the pull request. `main` then publishes the sample. |
| Building the package | Only TypeScript, no bundler (`tsconfig.build.json`) |
| Publishing the package | Public on npm, when a version tag is pushed. The repository is public too, under the BSD 2-Clause licence. |

The sample uses the TypeScript sources directly. Other apps get the built files from `dist/`.
`publishConfig` in `package.json` switches the entries, so a new entry belongs in both places.

## Where things are

| Folder | Content |
| --- | --- |
| `src/core/` | Hex calculations, map format, changes and their checks |
| `src/agent/` | The tools for AI agents: reading the map as text, and commands |
| `src/react/` | The component, its symbols, layers and styles |
| `demo/` | The sample, which uses the package like a real app |
| `evals/` | Tasks in plain words for trying the tools with an AI model |
| `tests/package/` | Installs the package in a new Next.js app |
| `tests/browser/` | Browser tests with the exported sample |

**Everything here is public:** the repository with its issues and pull requests, the sample and
the package. Never put private content, real campaigns or secrets into any of them.

## Rules

- **Three entries.** `@robertrug/hexmap` is the React component and is marked with
  `"use client"`. `@robertrug/hexmap/core` contains the map format, the hex calculations,
  and the changes. It must not import React or use browser APIs, because servers use it too.
  The same is true for `@robertrug/hexmap/agent`, the tools for AI agents.
- **Never call an AI model** in this repository without asking the owner, also not with
  `pnpm eval:agent`. It uses up the limits of their plan or costs money.
- **Never trust input in `core`.** Servers use `validateChanges` to check requests.
- **Changes name only what they touch,** never the whole map. This lets several players
  draw at the same time. Undo is a change too.
- **The saved format has a version number.** Maps saved by an earlier version must still open.
- **Keep it fast.** The largest map has 60 × 40 = 2,400 hexes. A change redraws only the
  hexes it touches.
- **Mouse, touch, and keyboard** can all use every tool. Terrain differs by symbol and not
  only by color, in light and dark mode.
- **No visible text in the code.** The app passes all texts in, so that it can translate them.
- **Few dependencies.** Give a good reason for every new runtime dependency, and don't add
  paid services.
- **Don't copy from [Kingmaker](https://github.com/daviddechaux/Kingmaker).** It is
  inspiration only: it has no licence, and its map and icons come from other authors. Note
  the source and licence of every icon that we don't draw ourselves.
- **Next.js changes between versions.** Read the guides in `node_modules/next/dist/docs/`
  of the installed version before writing Next.js code.
