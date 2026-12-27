# hexmap

A generic, editable [hex map](https://en.wikipedia.org/wiki/Hex_map) for React and Next.js, written in TypeScript. Players create their own maps of any region: they draw terrain and rivers, add locations, and move their icons across the map to track a journey.

**Everything on the map can be edited by the players, including the terrain.** A new map is blank. There is no built-in region, no fixed background picture, and nothing that belongs to one game or campaign.

**Try it:** [robertrug.github.io/hexmap](https://robertrug.github.io/hexmap/). The sample is public, this repository is private.

**Status:** the map, all tools and the sample work. Versions are published as a private package. See the [issues](https://github.com/robertrug/hexmap/issues).

The first app to use it is [pen-and-paper](https://github.com/robertrug/pen-and-paper/issues/109).

## What belongs here

| This package | The app that uses it |
| --- | --- |
| Drawing the map, all tools, undo and redo | Pages, menu, list of maps |
| Hex calculations | Accounts and access |
| The map format and its changes | Database, API, saving and its status |
| Checking and applying changes, also on a server | Which locations and characters exist |
| Terrain symbols and marker icons | Translated texts |

The package knows nothing about campaigns, accounts or databases, and it makes no network requests.

## Install

The package is private and comes from GitHub Packages, so every install needs a token that can read it.

1. Tell pnpm where to find the package. Add this line to `.npmrc` in your app:

   ```ini
   @robertrug:registry=https://npm.pkg.github.com
   ```

2. Create a [classic token](https://github.com/settings/tokens) with only the right `read:packages`. GitHub Packages doesn't take fine-grained tokens.
3. Save it on your computer, outside the app: `pnpm config set //npm.pkg.github.com/:_authToken <token>`. Never commit it.
4. `pnpm add @robertrug/hexmap`

On Vercel, add an environment variable `NPM_RC` with both lines, the one from step 1 and `//npm.pkg.github.com/:_authToken=<token>`. Add it with the Vercel CLI, so that the line break stays. See [private dependencies on Vercel](https://vercel.com/kb/guide/using-private-dependencies-with-vercel).

## Interface

Until version 1.0, names can still change. In that case the second number goes up.

Use the component in a file with `"use client"`, because `onChange` and `texts` contain functions. `core` and `agent` also work on the server.

```tsx
import {HexMap} from "@robertrug/hexmap";
import "@robertrug/hexmap/styles.css";

<HexMap
    map={map}
    mode="edit"               // or "view"
    onChange={(changes) => …} // only what changed, never the whole map
    markerChoices={choices}   // locations and characters the app offers
    renderMarkerDetails={…}   // for example a link to a character
    texts={texts}             // translated by the app
/>
```

```ts
// No React and no browser needed, so that a server can use it too.
import {applyChanges, createMap, readMap, validateChanges} from "@robertrug/hexmap/core";
```

- **`markerChoices`** are the locations and travelers that the app already knows. Players can also add locations that exist only on the map.
- **Markers** have an ID, a hex, a type, a label, an icon or color, and an optional `ref`. The app uses `ref` to find its own location or character. The package never reads it.
- **The app keeps the map.** It gets changes through `onChange`, applies them with `applyChanges` and saves them.
- **The saved format has a version number**, so that older maps can still be opened after an update. `readMap` checks a saved map.
- **AI agents** edit the same map with short commands through `@robertrug/hexmap/agent`. It provides the tools, and the app connects them to its AI. See [Interface for AI agents](docs/agent-interface.md).

## How a map is stored

A map is one JSON object. The package defines the format, and **the app decides where to save it**, for example in a database.

```json
{
  "version": 1,
  "columns": 30,
  "rows": 20,
  "terrain": {"1,1": "sea", "6,1": "plains", "8,1": "forest"},
  "rivers": ["13,9/14,9"],
  "markers": [
    {"id": "lakeholm", "type": "location", "hex": "14,10", "label": "Lakeholm", "icon": "city"},
    {"id": "group", "type": "group", "hex": "21,10", "label": "The Lantern Company", "color": "#a3214a", "journey": ["18,11", "19,11", "20,10"]}
  ]
}
```

| Part | Content |
| --- | --- |
| Hexes | Named "column,row", the same as the hex numbers on the map. `1,1` is at the top left. |
| `terrain` | One entry for each hex. Unexplored hexes are left out. |
| `rivers` | Connections between two neighboring hexes |
| `markers` | Locations and travelers in one list. Travelers also keep the hexes they came from in `journey`, oldest first. |

### The sample

- **The original** is written by hand in `demo/app/sample-map.ts`: terrain as a grid with one letter for each hex, such as `s` for sea and `f` for forest, and the locations as a list. The code turns both into the format above when the page loads.
- **Changes by a visitor** are saved only in their browser. After the first change, the whole map is in `localStorage` under the key `hexmap-sample`. "Restore sample" deletes it. Nothing is sent to a server.

## Develop

| Command | What it does |
| --- | --- |
| `pnpm install` | Install everything |
| `pnpm dev` | Open the sample at `http://localhost:3000` |
| `pnpm lint`, `pnpm typecheck`, `pnpm test` | Check the code |
| `PAGES_BASE_PATH=/hexmap pnpm build:demo`, then `pnpm test:browser` | Browser tests with the exported sample, in Chromium and WebKit |
| `pnpm build` | Build the package into `dist/` |
| `pnpm test:package` | Install the package in a new Next.js app outside the repository and build that app |

GitHub Actions checks each version of the code once, in the pull request. After a merge, `main` only publishes the sample on GitHub Pages, unless the code hasn't passed yet. Changes to documentation run no tests and publish nothing. To run everything again, start the workflow by hand.

Dependabot opens pull requests for updates every week.

## Publish a version

1. Change `version` in `package.json` in a pull request and merge it.
2. Push a tag with the same number: `git tag v0.1.0 origin/main && git push origin v0.1.0`

GitHub Actions then publishes the package, checks that it is private, and installs it in a new Next.js app.

## Rules

- All terrain symbols and icons are drawn for this package. If one ever comes from somewhere else, note its source and licence in `src/react/icons.tsx`.
- `react` and `react-dom` are peer dependencies. Every other runtime dependency needs a good reason.
- Colors come from CSS variables, so that the map fits the app and works in dark mode. The app doesn't need Tailwind.
- [daviddechaux/Kingmaker](https://github.com/daviddechaux/Kingmaker) is inspiration only. It has no licence, and its map and icons come from other authors. Don't copy code, icons or pictures. Its terrain is one fixed picture, which is exactly what this package does differently.
