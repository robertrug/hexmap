import {hexCenter, hexId, type HexId, type HexMapData, isOnMap, type Marker, neighbors, parseHex} from "../core/index.ts";
import {type Direction, DIRECTIONS, type Spot} from "./schema.ts";

/** A problem that the agent can solve. The message says how. */
export class Problem extends Error {}

/** Names come from players. Quotes show where they start and end, and that they are not part of the text around them. */
export const quote = (name: string) => JSON.stringify(name);

const plain = (name: string) => name.trim().replaceAll(/\s+/g, " ").toLocaleLowerCase();
export const sameName = (a: string, b: string) => plain(a) === plain(b);

/** How many letters have to change to get from one name to the other. */
function difference(a: string, b: string): number {
    let row = Array.from({length: b.length + 1}, (_, index) => index);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
        row = next;
    }
    return row[b.length]!;
}

export function closest(name: string, names: readonly string[]): string | null {
    const wanted = plain(name);
    const [best] = names.map((other) => ({other, score: plain(other).includes(wanted) || wanted.includes(plain(other)) ? 1 : difference(wanted, plain(other))}))
        .toSorted((a, b) => a.score - b.score);
    return best && best.score <= Math.max(2, wanted.length / 3) ? best.other : null;
}

const asHex = (text: string) => text.replaceAll(/\s/g, "");

export function findMarker(map: HexMapData, name: string, markers: readonly Marker[] = map.markers): Marker {
    const found = markers.filter(({label}) => sameName(label, name));
    if (found.length === 1) return found[0]!;
    if (found.length) throw new Problem(`${quote(name)} is on the map ${found.length} times, at ${found.map(({hex}) => hex).join(" and ")}. Use one of the hexes instead.`);
    const hex = asHex(name);
    if (parseHex(hex)) {
        const here = markers.filter((marker) => marker.hex === hex);
        if (here.length === 1) return here[0]!;
        throw new Problem(here.length ? `On ${hex} are ${here.map(({label}) => quote(label)).join(" and ")}. Use one of the names.` : `There is nothing to use on ${hex}.`);
    }
    const suggestion = closest(name, markers.map(({label}) => label));
    const meant = markers.find(({label}) => label === suggestion);
    throw new Problem(`There is no ${quote(name)}.${meant ? ` Did you mean ${quote(meant.label)} (${meant.hex})?` : " Use read_map to see the names."}`);
}

function onMap(map: HexMapData, hex: HexId): HexId {
    if (isOnMap(map, hex)) return hex;
    throw new Problem(`${hex} is outside the map. Columns go from 1 to ${map.columns} and rows from 1 to ${map.rows}.`);
}

/** Straight up and down there is no neighbor, so these two follow the column. */
export function go(from: HexId, direction: Direction, hexes: number): HexId {
    const {column, row} = parseHex(from)!;
    if (direction === "north") return hexId(column, row - hexes);
    if (direction === "south") return hexId(column, row + hexes);
    const side = ["north-east", "east", "south-east", "south-west", "west", "north-west"].indexOf(direction);
    let hex = from;
    for (let step = 0; step < hexes; step++) hex = neighbors(hex)[side]!;
    return hex;
}

export function findHex(map: HexMapData, spot: Spot): HexId {
    if (typeof spot !== "string") return onMap(map, go(findHex(map, spot.from), spot.go, spot.hexes));
    const hex = asHex(spot);
    return parseHex(hex) ? onMap(map, hex) : findMarker(map, spot).hex;
}

export function directionTo(from: HexId, to: HexId): Direction {
    const [a, b] = [hexCenter(from), hexCenter(to)];
    const turn = Math.atan2(b.x - a.x, a.y - b.y) / (Math.PI / 4);
    return DIRECTIONS[(Math.round(turn) + 8) % 8]!;
}
