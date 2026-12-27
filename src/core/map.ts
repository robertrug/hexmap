import {type HexId, hexId, hexLine, neighbors, parseHex} from "./geometry.ts";

export const TERRAINS = ["plains", "forest", "hills", "mountains", "swamp", "desert", "lake", "sea"] as const;
export const LOCATION_ICONS = ["city", "village", "castle", "ruin", "cave", "camp", "temple", "tower", "mine", "bridge", "harbor"] as const;
export const LIMITS = {columns: 60, rows: 40, markers: 500, journey: 1_000, changes: 2_400, label: 80, id: 64, ref: 200} as const;

export type Terrain = typeof TERRAINS[number];
export type LocationIcon = typeof LOCATION_ICONS[number];

type MarkerBase = {
    readonly id: string;
    readonly hex: HexId;
    readonly label: string;
    /** Lets the app find its own location or character. The package never reads it. */
    readonly ref?: string;
};
export type LocationMarker = MarkerBase & { readonly type: "location"; readonly icon: LocationIcon };
export type TravelerMarker = MarkerBase & {
    readonly type: "player" | "group";
    /** Such as "#a83246". */
    readonly color: string;
    /** The hexes it was on before, oldest first. */
    readonly journey: readonly HexId[];
};
export type Marker = LocationMarker | TravelerMarker;

/** A traveler or location of the app that can be put on the map. */
export type MarkerChoice = { readonly id: string; readonly label: string; readonly ref?: string } & (
    | { readonly type: "player" | "group"; readonly color: string }
    | { readonly type: "location"; readonly icon: LocationIcon }
);

export type HexMapData = {
    readonly version: 1;
    /** Hexes go from "1,1" to "columns,rows". */
    readonly columns: number;
    readonly rows: number;
    /** Hexes that are missing here are unexplored. */
    readonly terrain: Readonly<Record<HexId, Terrain>>;
    /** Connections between neighbors, see `riverId`. */
    readonly rivers: readonly string[];
    readonly markers: readonly Marker[];
};

export type Change =
    | { readonly type: "terrain"; readonly hex: HexId; readonly terrain: Terrain | null }
    | { readonly type: "river"; readonly from: HexId; readonly to: HexId; readonly present: boolean }
    /** Adds a marker, or replaces the one with this ID. */
    | { readonly type: "marker"; readonly marker: Marker }
    | { readonly type: "remove-marker"; readonly id: string }
    /** The next step of a journey. */
    | { readonly type: "move"; readonly id: string; readonly hex: HexId }
    /** Takes the last step of a journey back. */
    | { readonly type: "remove-step"; readonly id: string };

export type Problem = { readonly index: number; readonly message: string };
export type Validation = { readonly ok: true; readonly changes: Change[] } | { readonly ok: false; readonly problems: Problem[] };

export function createMap(columns = 30, rows = 20): HexMapData {
    const fits = (value: number, max: number) => Number.isInteger(value) && value >= 1 && value <= max;
    if (!fits(columns, LIMITS.columns) || !fits(rows, LIMITS.rows)) throw new Error(`A map has 1 to ${LIMITS.columns} columns and 1 to ${LIMITS.rows} rows.`);
    return {version: 1, columns, rows, terrain: {}, rivers: [], markers: []};
}

export function isOnMap(map: Pick<HexMapData, "columns" | "rows">, hex: HexId): boolean {
    const at = parseHex(hex);
    return !!at && at.column >= 1 && at.row >= 1 && at.column <= map.columns && at.row <= map.rows;
}

export function allHexes({columns, rows}: Pick<HexMapData, "columns" | "rows">): HexId[] {
    return Array.from({length: columns * rows}, (_, index) => hexId(index % columns + 1, Math.floor(index / columns) + 1));
}

/** The straight line between two hexes of the map. Along an edge it stays inside. */
export function pathOnMap(map: Pick<HexMapData, "columns" | "rows">, from: HexId, to: HexId): HexId[] {
    const path = hexLine(from, to);
    return path.every((hex) => isOnMap(map, hex)) ? path : hexLine(from, to, -1);
}

export const terrainAt = (map: HexMapData, hex: HexId): Terrain | null => Object.hasOwn(map.terrain, hex) ? map.terrain[hex]! : null;

/** The same for both directions. */
export function riverId(from: HexId, to: HexId): string {
    const [a, b] = [parseHex(from)!, parseHex(to)!];
    return a.row < b.row || (a.row === b.row && a.column < b.column) ? `${from}/${to}` : `${to}/${from}`;
}

function applyOne(map: HexMapData, change: Change): HexMapData {
    switch (change.type) {
        case "terrain": {
            if (terrainAt(map, change.hex) === change.terrain) return map;
            const terrain = {...map.terrain};
            if (change.terrain) terrain[change.hex] = change.terrain;
            else delete terrain[change.hex];
            return {...map, terrain};
        }
        case "river": {
            const id = riverId(change.from, change.to);
            if (map.rivers.includes(id) === change.present) return map;
            return {...map, rivers: change.present ? [...map.rivers, id] : map.rivers.filter((river) => river !== id)};
        }
        case "marker": {
            const {marker} = change;
            const known = map.markers.some(({id}) => id === marker.id);
            return {...map, markers: known ? map.markers.map((other) => other.id === marker.id ? marker : other) : [...map.markers, marker]};
        }
        case "remove-marker":
            return map.markers.some(({id}) => id === change.id) ? {...map, markers: map.markers.filter(({id}) => id !== change.id)} : map;
        case "move":
            return {...map, markers: map.markers.map((marker) => marker.id !== change.id || marker.type === "location" || marker.hex === change.hex
                ? marker : {...marker, hex: change.hex, journey: [...marker.journey, marker.hex]})};
        case "remove-step":
            return {...map, markers: map.markers.map((marker) => marker.id !== change.id || marker.type === "location" || !marker.journey.length
                ? marker : {...marker, hex: marker.journey.at(-1)!, journey: marker.journey.slice(0, -1)})};
    }
}

/** Returns a new map and never changes the given one. Check changes from outside with `validateChanges` first. */
export function applyChanges(map: HexMapData, changes: readonly Change[]): HexMapData {
    let next = map;
    // Copied only once, because one stroke or command can change thousands of hexes.
    let terrain: Record<HexId, Terrain> | null = null;
    for (const change of changes) {
        if (change.type !== "terrain") {
            next = applyOne(next, change);
            continue;
        }
        if (terrainAt(terrain ? {...next, terrain} : next, change.hex) === change.terrain) continue;
        terrain ??= {...map.terrain};
        if (change.terrain) terrain[change.hex] = change.terrain;
        else delete terrain[change.hex];
    }
    return terrain ? {...next, terrain} : next;
}

function invertOne(map: HexMapData, change: Change): Change | null {
    const marker = (id: string) => map.markers.find((other) => other.id === id);
    switch (change.type) {
        case "terrain": {
            const before = terrainAt(map, change.hex);
            return before === change.terrain ? null : {type: "terrain", hex: change.hex, terrain: before};
        }
        case "river":
            return map.rivers.includes(riverId(change.from, change.to)) === change.present ? null : {...change, present: !change.present};
        case "marker": {
            const before = marker(change.marker.id);
            return before ? {type: "marker", marker: before} : {type: "remove-marker", id: change.marker.id};
        }
        case "remove-marker": {
            const before = marker(change.id);
            return before ? {type: "marker", marker: before} : null;
        }
        case "move": {
            const before = marker(change.id);
            return before && before.hex !== change.hex ? {type: "remove-step", id: change.id} : null;
        }
        case "remove-step": {
            const before = marker(change.id);
            return before && before.type !== "location" && before.journey.length ? {type: "move", id: change.id, hex: before.hex} : null;
        }
    }
}

/** The changes that take these ones back. Changes without an effect are left out. */
export function invertChanges(map: HexMapData, changes: readonly Change[]): Change[] {
    const inverse: Change[] = [];
    const terrain = new Map<HexId, Terrain | null>();
    let current = map;
    for (const change of changes) {
        if (change.type === "terrain") {
            const before = terrain.has(change.hex) ? terrain.get(change.hex)! : terrainAt(map, change.hex);
            if (before === change.terrain) continue;
            inverse.push({type: "terrain", hex: change.hex, terrain: before});
            terrain.set(change.hex, change.terrain);
            continue;
        }
        const back = invertOne(current, change);
        if (!back) continue;
        inverse.push(back);
        current = applyOne(current, change);
    }
    return inverse.reverse();
}

type Unknown = Record<string, unknown>;
const isObject = (value: unknown): value is Unknown => typeof value === "object" && value !== null && !Array.isArray(value);
const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T => values.includes(value as T);
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;

/** On one line and without invisible characters, because labels are also read by programs. */
export const cleanLabel = (label: string) => label.replaceAll(/[\s\p{Cc}\u202a-\u202e\u2066-\u2069\ufeff]+/gu, " ").trim();

class Invalid extends Error {}

function readHex(map: HexMapData, value: unknown): HexId {
    if (typeof value !== "string" || !parseHex(value)) throw new Invalid(`${JSON.stringify(value) ?? "Nothing"} is not a hex. Write it as "column,row", for example "5,3".`);
    if (!isOnMap(map, value)) throw new Invalid(`${value} is outside the map. Columns go from 1 to ${map.columns} and rows from 1 to ${map.rows}.`);
    return value;
}

function readId(value: unknown): string {
    if (!isText(value, LIMITS.id)) throw new Invalid(`An ID needs 1 to ${LIMITS.id} characters.`);
    return value;
}

function readMarker(map: HexMapData, value: unknown): Marker {
    if (!isObject(value)) throw new Invalid("The marker is missing.");
    if (!isText(value.label, LIMITS.label) || !cleanLabel(value.label)) throw new Invalid(`A marker needs a label with 1 to ${LIMITS.label} characters.`);
    if (value.ref !== undefined && !isText(value.ref, LIMITS.ref)) throw new Invalid(`A ref needs 1 to ${LIMITS.ref} characters.`);
    const base = {id: readId(value.id), hex: readHex(map, value.hex), label: cleanLabel(value.label), ...(value.ref === undefined ? {} : {ref: value.ref})};
    if (value.type === "location") {
        if (!isOneOf(LOCATION_ICONS, value.icon)) throw new Invalid(`Unknown icon. Use one of: ${LOCATION_ICONS.join(", ")}.`);
        return {...base, type: "location", icon: value.icon};
    }
    if (value.type !== "player" && value.type !== "group") throw new Invalid("A marker is a location, a player or a group.");
    if (typeof value.color !== "string" || !/^#[0-9a-f]{6}$/i.test(value.color)) throw new Invalid("A color looks like #a83246.");
    const journey = value.journey ?? [];
    if (!Array.isArray(journey) || journey.length > LIMITS.journey) throw new Invalid(`A journey is a list of up to ${LIMITS.journey} hexes.`);
    return {...base, type: value.type, color: value.color, journey: journey.map((hex) => readHex(map, hex))};
}

function readChange(map: HexMapData, value: unknown): Change {
    if (!isObject(value)) throw new Invalid("A change is an object with a type.");
    const existing = () => {
        const id = readId(value.id);
        const marker = map.markers.find((other) => other.id === id);
        if (!marker) throw new Invalid(`There is no marker with the ID ${id}.`);
        return marker;
    };
    const traveler = () => {
        const marker = existing();
        if (marker.type === "location") throw new Invalid(`${marker.label} is a location and has no journey.`);
        return marker;
    };
    switch (value.type) {
        case "terrain":
            if (value.terrain !== null && !isOneOf(TERRAINS, value.terrain)) throw new Invalid(`Unknown terrain. Use null or one of: ${TERRAINS.join(", ")}.`);
            return {type: "terrain", hex: readHex(map, value.hex), terrain: value.terrain};
        case "river": {
            const [from, to] = [readHex(map, value.from), readHex(map, value.to)];
            if (!neighbors(from).includes(to)) throw new Invalid(`A river connects neighbors, but ${from} and ${to} are not.`);
            if (typeof value.present !== "boolean") throw new Invalid("present is true or false.");
            return {type: "river", from, to, present: value.present};
        }
        case "marker": {
            const marker = readMarker(map, value.marker);
            if (map.markers.length >= LIMITS.markers && !map.markers.some(({id}) => id === marker.id)) throw new Invalid(`A map has up to ${LIMITS.markers} markers.`);
            return {type: "marker", marker};
        }
        case "remove-marker":
            return {type: "remove-marker", id: existing().id};
        case "move": {
            const marker = traveler();
            if (marker.journey.length >= LIMITS.journey) throw new Invalid(`A journey has up to ${LIMITS.journey} steps.`);
            return {type: "move", id: marker.id, hex: readHex(map, value.hex)};
        }
        case "remove-step":
            return {type: "remove-step", id: traveler().id};
        default:
            throw new Invalid("Unknown type of change.");
    }
}

/**
 * Checks changes from outside, for example from a request. Every change is checked against the map as
 * the ones before it leave it, so that a marker can be added and moved at once. Unknown fields are dropped.
 */
export function validateChanges(map: HexMapData, input: unknown, max: number = LIMITS.changes): Validation {
    if (!Array.isArray(input)) return {ok: false, problems: [{index: 0, message: "Changes are a list."}]};
    if (input.length > max) return {ok: false, problems: [{index: max, message: `Up to ${max} changes are allowed at once.`}]};
    const changes: Change[] = [];
    const problems: Problem[] = [];
    let current = map;
    input.forEach((value, index) => {
        try {
            const change = readChange(current, value);
            // Terrain and rivers never decide whether a later change is valid. Skipping them keeps large requests fast.
            if (change.type !== "terrain" && change.type !== "river") current = applyOne(current, change);
            changes.push(change);
        } catch (error) {
            if (!(error instanceof Invalid)) throw error;
            problems.push({index, message: error.message});
        }
    });
    return problems.length ? {ok: false, problems} : {ok: true, changes};
}

/** Reads a saved map. Returns null if it is not one. */
export function readMap(input: unknown): HexMapData | null {
    if (!isObject(input) || input.version !== 1 || !isObject(input.terrain) || !Array.isArray(input.rivers) || !Array.isArray(input.markers)) return null;
    let empty: HexMapData;
    try {
        empty = createMap(input.columns as number, input.rows as number);
    } catch {
        return null;
    }
    const checked = validateChanges(empty, [
        ...Object.entries(input.terrain).map(([hex, terrain]) => ({type: "terrain", hex, terrain})),
        ...input.rivers.map((river) => {
            const [from, to] = String(river).split("/");
            return {type: "river", from, to, present: true};
        }),
        ...input.markers.map((marker) => ({type: "marker", marker})),
    ], Number.POSITIVE_INFINITY);
    if (!checked.ok) return null;
    // Built directly, because applying thousands of changes one by one copies the terrain each time.
    const terrain: Record<HexId, Terrain> = {};
    const rivers = new Set<string>();
    const markers = new Map<string, Marker>();
    for (const change of checked.changes) {
        if (change.type === "terrain" && change.terrain) terrain[change.hex] = change.terrain;
        if (change.type === "river") rivers.add(riverId(change.from, change.to));
        if (change.type === "marker") markers.set(change.marker.id, change.marker);
    }
    return {...empty, terrain, rivers: [...rivers], markers: [...markers.values()]};
}
