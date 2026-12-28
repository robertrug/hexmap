# Development

For work on the package itself. How to use it is in the [README](../README.md), which is also public on npm. **Don't put anything private into this repository, its issues or its pull requests.**

This repository, the package and the [sample](https://robertrug.github.io/hexmap/) are public, under the BSD 2-Clause licence. The first app to use the package is [pen-and-paper](https://github.com/robertrug/pen-and-paper/issues/109).

## What belongs here

| This package | The app that uses it |
| --- | --- |
| Drawing the map, all tools, undo and redo | Pages, menu, list of maps |
| Hex calculations | Accounts and access |
| The map format and its changes | Database, API, saving and its status |
| Checking and applying changes, also on a server | Which locations and characters exist |
| Terrain symbols and marker icons | Translated texts |

The package knows nothing about campaigns, accounts or databases, and it makes no network requests.

## Commands and checks

| Command | What it does |
| --- | --- |
| `pnpm install` | Install everything |
| `pnpm dev` | Open the sample at `http://localhost:3000` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Check the code |
| `PAGES_BASE_PATH=/hexmap pnpm build:demo`, then `pnpm test:browser` | Browser tests with the exported sample, in Chromium and WebKit |
| `pnpm build` | Build the package into `dist/` |
| `pnpm eval:agent` | Let a Claude model try the tools for agents. **Only when the owner says so**, see [Interface for AI agents](agent-interface.md#tests). |
| `pnpm test:package` | Install the package in a new Next.js app outside the repository and build that app |

GitHub Actions checks each version of the code once, in the pull request. After a merge, `main` only publishes the sample on GitHub Pages, unless the code hasn't passed yet. Changes to documentation run no tests and publish nothing. To run everything again, start the workflow by hand.

Dependabot opens pull requests for updates every week.

## Publish a version

1. Change `version` in `package.json` in a pull request and merge it.
2. Push a tag with the same number: `git tag v0.1.1 origin/main && git push origin v0.1.1`

`.github/workflows/release.yml` publishes it on [npm](https://www.npmjs.com/package/@robertrug/hexmap) and installs it in a new Next.js app. A version can't be changed later, only followed by a new one.

There is no npm token. npm trusts this workflow, which is set on npmjs.com under the settings of the package, "Trusted publisher": user `robertrug`, repository `hexmap`, workflow `release.yml`, no environment, with `npm publish` allowed. If the file or the repository gets a new name, it has to be set again.

## The sample

- **The original** is written by hand in `demo/app/sample-map.ts`: terrain as a grid with one letter for each hex, such as `s` for sea and `f` for forest, and the locations as a list. The code turns both into the format above when the page loads.
- **Changes by a visitor** are saved only in their browser. After the first change, the whole map is in `localStorage` under the key `hexmap-sample`. "Restore sample" deletes it. Nothing is sent to a server.

## Rules

- All terrain symbols and icons are drawn for this package. If one ever comes from somewhere else, note its source and licence in `src/react/icons.tsx`.
- `react` and `react-dom` are peer dependencies. Every other runtime dependency needs a good reason.
- Colors come from CSS variables, so that the map fits the app and works in dark mode. The app doesn't need Tailwind.
- [daviddechaux/Kingmaker](https://github.com/daviddechaux/Kingmaker) is inspiration only. It has no licence, and its map and icons come from other authors. Don't copy code, icons or pictures. Its terrain is one fixed picture, which is exactly what this package does differently.
