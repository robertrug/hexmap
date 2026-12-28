# hexmap

A generic, editable [hex map](https://en.wikipedia.org/wiki/Hex_map) for React and Next.js, written in TypeScript. Players create their own maps of any region: they draw terrain and rivers, add locations, and move their icons across the map to track a journey.

**Everything on the map can be edited by the players, including the terrain.** A new map is blank. There is no built-in region, no fixed background picture, and nothing that belongs to one game or campaign.

**Try it:** [robertrug.github.io/hexmap](https://robertrug.github.io/hexmap/)

The package draws the map and checks and applies changes. Your app keeps the map, saves it, and decides who may edit it. The package makes no network requests and knows nothing about accounts or databases.

## Install

```sh
pnpm add @robertrug/hexmap
```

The package is public on [npm](https://www.npmjs.com/package/@robertrug/hexmap), so no token is needed.

It needs React 19 and has no other dependencies. The app doesn't need Tailwind. Colors come from CSS variables that start with `--hexmap-`.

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

### AI agents

AI agents edit the same map with short commands. The package provides two tools, `read_map` and `edit_map`, and your app connects them to its AI:

```ts
import {agentTools, runAgentTool} from "@robertrug/hexmap/agent";

agentTools; // name, description and JSON Schema of each tool
const {text, changes} = runAgentTool(map, "edit_map", {commands: [
    {do: "add", name: "Broken Tower", icon: "ruin", at: {from: "Lakeholm", go: "south-east", hexes: 4}},
]});
// Give the text to the agent. Check and save the changes like those of a player.
```

To see what an agent reads and which commands work, open "Agent commands" on the [sample page](https://robertrug.github.io/hexmap/). Give an agent no more rights than the player who asked.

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

## Publish a new version

For the maintainers of this package:

1. Change `version` in `package.json` in a pull request and merge it.
2. Push a tag with the same number, for example:

   ```sh
   git fetch origin
   git tag v1.2.3 origin/main && git push origin v1.2.3
   ```

GitHub Actions then publishes the version on npm, without a stored token, and installs it in a new Next.js app as a test. A published version can't be changed later, only followed by a new one.

## Licence

[BSD 2-Clause](https://opensource.org/license/bsd-2-clause). You can use, change and share hexmap freely in any project, including commercial ones.

If you pass it on, alone or as part of your project, include the text of the `LICENSE` file, for example in the documentation of your code. It names this project:

```text
Copyright (c) 2026 Robert G., hexmap (https://github.com/robertrug/hexmap)
```

Nothing has to be shown on your website or in your app. All terrain symbols and icons are drawn for this package and have the same licence.
