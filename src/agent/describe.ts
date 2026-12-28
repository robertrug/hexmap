import {distance, hexId, type HexId, type HexMapData, type MarkerChoice, neighbors, parseHex, terrainAt, type Terrain, TERRAINS} from "../core/index.ts";
import {directionTo, findHex, quote} from "./places.ts";
import type {Spot} from "./schema.ts";

const LETTERS: Readonly<Record<Terrain, string>> = {plains: "p", forest: "f", hills: "h", mountains: "m", swamp: "w", desert: "d", lake: "l", sea: "s"};
const isWater = (terrain: Terrain | null) => terrain === "lake" || terrain === "sea";
const count = (number: number, one: string) => `${number} ${one}${number === 1 ? "" : "s"}`;

function connections(map: HexMapData) {
    const rivers = new Map<HexId, HexId[]>();
    for (const river of map.rivers) {
        const [a, b] = river.split("/") as [HexId, HexId];
        rivers.set(a, [...rivers.get(a) ?? [], b]);
        rivers.set(b, [...rivers.get(b) ?? [], a]);
    }
    return rivers;
}

/** The rivers as paths. A path ends where the river ends or forks. */
export function riverPaths(map: HexMapData): HexId[][] {
    const rivers = connections(map);
    const used = new Set<string>();
    const paths: HexId[][] = [];
    const follow = (start: HexId, next: HexId) => {
        const path = [start];
        let [from, to] = [start, next];
        while (!used.has([from, to].toSorted().join("/"))) {
            used.add([from, to].toSorted().join("/"));
            path.push(to);
            const others = rivers.get(to)!.filter((hex) => hex !== from);
            if (rivers.get(to)!.length !== 2) break;
            [from, to] = [to, others[0]!];
        }
        if (path.length > 1) paths.push(path);
    };
    // First from every end and fork. What is left then goes in circles.
    for (const [hex, others] of rivers) if (others.length !== 2) for (const other of others) follow(hex, other);
    for (const [hex, others] of rivers) for (const other of others) follow(hex, other);
    return paths;
}

/** Such as "on plains, on a river, next to a lake". */
export function surroundings(map: HexMapData, hex: HexId): string {
    const terrain = terrainAt(map, hex);
    const near = new Set(neighbors(hex).map((other) => terrainAt(map, other)));
    return [
        terrain ? `on ${terrain}` : "on unexplored land",
        ...(map.rivers.some((river) => river.split("/").includes(hex)) ? ["on a river"] : []),
        ...(["lake", "sea"] as const).filter((water) => near.has(water) && !isWater(terrain)).map((water) => `next to ${water === "sea" ? "the sea" : "a lake"}`),
    ].join(", ");
}

/** Every hex, so that an agent can follow or remove a river. Only very long paths are shortened, always with both ends. */
function waypoints(path: readonly HexId[], max = 40): string {
    if (path.length <= max) return path.join(" ");
    return Array.from({length: max}, (_, index) => path[Math.round((index * (path.length - 1)) / (max - 1))]!).join(" ... ");
}

function grid(map: HexMapData, center: HexId | null, radius: number): string[] {
    const {column, row} = center ? parseHex(center)! : {column: 0, row: 0};
    const range = (at: number, max: number) => center ? [Math.max(1, at - radius), Math.min(max, at + radius)] as const : [1, max] as const;
    const [[left, right], [top, bottom]] = [range(column, map.columns), range(row, map.rows)];
    let header = "        ";
    for (let at = left; at <= right; at += 10) header += String(at).padEnd(10);
    const lines = Array.from({length: bottom - top + 1}, (_, index) => {
        const letters = Array.from({length: right - left + 1}, (_, across) => {
            const terrain = terrainAt(map, hexId(left + across, top + index));
            return terrain ? LETTERS[terrain] : ".";
        });
        return `row ${String(top + index).padStart(2)}  ${letters.join("")}`;
    });
    return [header.trimEnd(), ...lines];
}

/** The map as a short text for an AI agent. Everything that needs counting or measuring is already worked out. */
export function describeMap(map: HexMapData, {around, radius = 5, choices = []}: { readonly around?: Spot; readonly radius?: number; readonly choices?: readonly MarkerChoice[] } = {}): string {
    const center = around === undefined ? null : findHex(map, around);
    const shown = (hex: HexId) => !center || distance(center, hex) <= radius;
    const locations = map.markers.filter(({type}) => type === "location");
    const missing = choices.filter(({id}) => !map.markers.some((marker) => marker.id === id));
    const list = (title: string, lines: readonly string[]) => lines.length ? ["", title, ...lines.map((line) => `- ${line}`)] : [];
    const drawn = Object.keys(map.terrain).length;

    return [
        `Map: ${map.columns} columns, ${map.rows} rows. Hexes are "column,row". 1,1 is at the top left, which is north-west.`,
        "Odd rows are moved half a hex to the right (east).",
        `Legend: ${TERRAINS.map((terrain) => `${LETTERS[terrain]} ${terrain}`).join(", ")}, . unexplored`,
        ...(center ? [`Only the part up to ${radius} ${radius === 1 ? "hex" : "hexes"} around ${center}. The first letter of each row is column ${Math.max(1, parseHex(center)!.column - radius)}.`] : []),
        "",
        ...(drawn ? grid(map, center, radius) : ["No terrain is drawn yet. Every hex is unexplored."]),
        ...list("Locations", locations.filter(({hex}) => shown(hex)).map((marker) => `${quote(marker.label)} (${marker.type === "location" ? marker.icon : ""}) at ${marker.hex}, ${surroundings(map, marker.hex)}`)),
        ...list("Travelers", map.markers.filter(({hex}) => shown(hex)).flatMap((marker) => {
            if (marker.type === "location") return [];
            const [nearest] = locations.map((location) => ({location, far: distance(marker.hex, location.hex)})).toSorted((a, b) => a.far - b.far);
            const from = marker.journey.at(-1);
            return [[
                `${quote(marker.label)} (${marker.type}) at ${marker.hex}, ${surroundings(map, marker.hex)}.`,
                from ? `${count(marker.journey.length, "step")} so far, the last one from ${from}.` : "No steps yet.",
                nearest ? nearest.far ? `Nearest location: ${quote(nearest.location.label)}, ${nearest.far} ${nearest.far === 1 ? "hex" : "hexes"} ${directionTo(marker.hex, nearest.location.hex)}.` : `At ${quote(nearest.location.label)}.` : "",
            ].filter(Boolean).join(" ")];
        })),
        ...list("Rivers", riverPaths(map).filter((path) => path.some(shown)).map((path) => `${count(path.length - 1, "connection")}: ${waypoints(path)}, from ${terrainAt(map, path[0]!) ?? "unexplored"} to ${terrainAt(map, path.at(-1)!) ?? "unexplored"}`)),
        ...list("Known, but not on the map yet", missing.map((choice) => `${quote(choice.label)} (${choice.type === "location" ? choice.icon : choice.type})`)),
    ].join("\n");
}
