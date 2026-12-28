import {distance, type HexId, type HexMapData, neighbors, terrainAt} from "../src/core/index.ts";
import {riverPaths} from "../src/agent/describe.ts";
import type {Command} from "../src/agent/index.ts";
import {directionTo} from "../src/agent/places.ts";

/**
 * Things a player could ask for, all on the map of the sample. `check` accepts every good answer.
 * `solution` is only one of them and proves that the task can be done.
 * `run.ts` lets a real model try them, but only when the owner says so.
 */
export type AgentTask = { readonly ask: string; readonly check: (after: HexMapData, before: HexMapData) => boolean; readonly solution: readonly Command[] };

const marker = (map: HexMapData, name: string) => map.markers.find(({label}) => label.toLowerCase() === name.toLowerCase());
const at = (map: HexMapData, name: string): HexId => marker(map, name)?.hex ?? "0,0";
const terrain = (map: HexMapData, kind: string | null, hexes = Object.keys(map.terrain)) => hexes.filter((hex) => terrainAt(map, hex) === kind).length;
const journey = (map: HexMapData, name: string) => {
    const found = marker(map, name);
    return found && found.type !== "location" ? [...found.journey, found.hex] : [];
};
const around = (map: HexMapData, center: HexId, radius: number) => Object.keys(map.terrain).filter((hex) => distance(center, hex) <= radius);
const unchanged = (after: HexMapData, before: HexMapData, except: readonly string[]) => before.markers.every((old) => except.includes(old.label) || JSON.stringify(marker(after, old.label)) === JSON.stringify(old));
const lakes = (map: HexMapData) => Object.keys(map.terrain).filter((hex) => terrainAt(map, hex) === "lake");

export const agentTasks: readonly AgentTask[] = [
    {
        ask: "Put a village called Northshore on the north shore of the lake.",
        check: (map) => marker(map, "Northshore")?.type === "location" && neighbors(at(map, "Northshore")).some((hex) => terrainAt(map, hex) === "lake") && Number(at(map, "Northshore").split(",")[1]) <= 8,
        solution: [{do: "add", name: "Northshore", icon: "village", at: "16,7"}],
    },
    {
        ask: "There is a ruined tower four hexes south-east of Lakeholm. Call it Broken Tower.",
        check: (map) => distance(at(map, "Broken Tower"), at(map, "Lakeholm")) === 4 && directionTo(at(map, "Lakeholm"), at(map, "Broken Tower")) === "south-east",
        solution: [{do: "add", name: "Broken Tower", icon: "ruin", at: {from: "Lakeholm", go: "south-east", hexes: 4}}],
    },
    {
        ask: "The company goes to Old Bridge and then on to Saltspire.",
        check: (map, before) => {
            const [now, then] = [journey(map, "The Lantern Company"), journey(before, "The Lantern Company")];
            const added = now.slice(then.length);
            return now.slice(0, then.length).join() === then.join() && added.includes(at(map, "Old Bridge")) && added.at(-1) === at(map, "Saltspire");
        },
        solution: [{do: "travel", who: "The Lantern Company", through: ["Old Bridge", "Saltspire"]}],
    },
    {
        ask: "The last move of the company was a mistake. Take it back.",
        check: (map, before) => journey(map, "The Lantern Company").join() === journey(before, "The Lantern Company").slice(0, -1).join(),
        solution: [{do: "undo-step", who: "The Lantern Company"}],
    },
    {
        ask: "Aria is not in the forest. She was in Crowstead the whole time.",
        check: (map) => at(map, "Aria Fenn") === at(map, "Crowstead") && journey(map, "Aria Fenn").length === 1,
        solution: [{do: "move", what: "Aria Fenn", to: "Crowstead"}],
    },
    {
        ask: "Borin joins us in Gullhaven.",
        check: (map) => at(map, "Borin") === at(map, "Gullhaven") && marker(map, "Borin")?.id === "borin",
        solution: [{do: "travel", who: "Borin", through: ["Gullhaven"]}],
    },
    {
        ask: "The lake has dried up. It is all swamp now.",
        check: (map, before) => lakes(map).length === 0 && lakes(before).every((hex) => terrainAt(map, hex) === "swamp"),
        solution: [{do: "fill", terrain: "swamp", area: {connected: "16,9"}, replace: true}],
    },
    {
        ask: "The unexplored land in the north-east is mountains.",
        check: (map, before) => terrain(map, "mountains") > terrain(before, "mountains") + 15 && Object.entries(before.terrain).every(([hex, kind]) => terrainAt(map, hex) === kind),
        solution: [{do: "fill", terrain: "mountains", area: {connected: "30,1"}}],
    },
    {
        ask: "A forest grows around Saltspire, two hexes wide in every direction.",
        check: (map) => terrain(map, "forest", around(map, at(map, "Saltspire"), 2)) === 19,
        solution: [{do: "fill", terrain: "forest", area: {around: "Saltspire", radius: 2}, replace: true}],
    },
    {
        ask: "Draw a river from Saltspire to the sea in the south.",
        check: (map) => riverPaths(map).some((path) => [path[0], path.at(-1)].includes(at(map, "Saltspire")) && [path[0]!, path.at(-1)!].some((end) => terrainAt(map, end) === "sea")),
        solution: [{do: "river", through: ["Saltspire", "26,20"]}],
    },
    {
        ask: "The river from Lakeholm's lake to the western sea does not exist. Remove it.",
        check: (map, before) => map.rivers.length === before.rivers.length - 11 && !map.rivers.some((river) => river.includes("7,9")),
        solution: [{do: "remove-river", through: ["14,9", "11,9", "9,8", "7,9", "4,9"]}],
    },
    {
        ask: "Mirefort has been rebuilt and is now called Newfort.",
        check: (map, before) => at(map, "Newfort") === at(before, "Mirefort") && marker(map, "Newfort")?.id === marker(before, "Mirefort")?.id,
        solution: [{do: "rename", what: "Mirefort", name: "Newfort"}, {do: "change-icon", what: "Newfort", icon: "castle"}],
    },
    {
        ask: "Owl Camp was only a rumor. Take it off the map.",
        check: (map, before) => !marker(map, "Owl Camp") && map.markers.length === before.markers.length - 1,
        solution: [{do: "remove", what: "Owl Camp"}],
    },
    {
        ask: "We finally found Deepmaw. It is in the mountains right next to Cinderdeep.",
        check: (map) => marker(map, "Deepmaw")?.id === "deepmaw" && distance(at(map, "Deepmaw"), at(map, "Cinderdeep")) === 1 && terrainAt(map, at(map, "Deepmaw")) === "mountains",
        solution: [{do: "add", name: "Deepmaw", icon: "cave", at: {from: "Cinderdeep", go: "west", hexes: 1}}],
    },
    {
        ask: "Reedwatch is one hex too far west. Move it.",
        check: (map, before) => at(map, "Reedwatch") === neighbors(at(before, "Reedwatch"))[1],
        solution: [{do: "move", what: "Reedwatch", to: {from: "Reedwatch", go: "east", hexes: 1}}],
    },
    {
        ask: "A mountain range runs from Crowstead east to the river at Old Bridge.",
        check: (map, before) => terrain(map, "mountains") >= terrain(before, "mountains") + 8 && [at(map, "Crowstead"), at(map, "Old Bridge")].every((end) => terrain(map, "mountains", around(map, end, 2)) > 0),
        solution: [{do: "fill", terrain: "mountains", area: {through: ["Crowstead", "Old Bridge"]}, replace: true}],
    },
    {
        ask: "There is a small island with a harbor called Gull Rock in the sea, three hexes west of Gullhaven.",
        check: (map) => marker(map, "Gull Rock")?.type === "location" && distance(at(map, "Gull Rock"), at(map, "Gullhaven")) === 3 && !["sea", null].includes(terrainAt(map, at(map, "Gull Rock"))),
        solution: [{do: "fill", terrain: "plains", area: {hexes: ["3,4"]}, replace: true}, {do: "add", name: "Gull Rock", icon: "harbor", at: "3,4"}],
    },
    {
        ask: "Selwyn starts in Lakeholm, follows the company to where it is now, and then goes back to Lakeholm.",
        check: (map) => {
            const way = journey(map, "Selwyn Oke");
            return way[0] === at(map, "Lakeholm") && way.at(-1) === at(map, "Lakeholm") && way.includes(at(map, "The Lantern Company"));
        },
        solution: [{do: "travel", who: "Selwyn Oke", through: ["Lakeholm", "The Lantern Company", "Lakeholm"]}],
    },
    {
        ask: "We have never been in the far south-west. Make the sea in the corner there unexplored again, about five hexes around the corner.",
        check: (map, before) => terrain(before, "sea") - terrain(map, "sea") >= 10 && terrainAt(map, "1,20") === null && unchanged(map, before, []),
        solution: [{do: "fill", terrain: null, area: {around: "1,20", radius: 5}, replace: true}],
    },
    {
        ask: "Which location is closest to the company? Don't change anything.",
        check: (map, before) => JSON.stringify(map) === JSON.stringify(before),
        solution: [],
    },
];
