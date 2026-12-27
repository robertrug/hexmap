# hexmap

A generic, editable [hex map](https://en.wikipedia.org/wiki/Hex_map) for React and Next.js, written in TypeScript. Players create their own maps of any region: they draw terrain and rivers, add locations, and move their icons across the map to track a journey.

**Everything on the map can be edited by the players, including the terrain.** A new map is blank. There is no built-in region, no fixed background picture, and nothing that belongs to one game or campaign.

**Status:** planned, no code yet. See the [issues](https://github.com/robertrug/hexmap/issues).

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

## Planned interface

Names can still change while building.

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
import {applyChanges, createMap, validateChanges} from "@robertrug/hexmap/core";
```

- **Markers** have an ID, a hex, a type, a label, an icon or color, and an optional `ref`. The app uses `ref` to find its own location or character. The package never reads it.
- **The app keeps the map.** It gets changes through `onChange`, applies them with `applyChanges` and saves them.
- **The saved format has a version number**, so that older maps can still be opened after an update.

## Rules

- `react` and `react-dom` are peer dependencies. Every other runtime dependency needs a good reason.
- Colors come from CSS variables, so that the map fits the app and works in dark mode. The app doesn't need Tailwind.
- [daviddechaux/Kingmaker](https://github.com/daviddechaux/Kingmaker) is inspiration only. It has no licence, and its map and icons come from other authors. Don't copy code, icons or pictures. Its terrain is one fixed picture, which is exactly what this package does differently.
