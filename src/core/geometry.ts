/**
 * Hexes have a corner at the top, and odd rows are moved half a hex to the right.
 * A hex is named "column,row", the same way on the map, in the saved format and in changes.
 * Lengths are in units of the hex radius.
 */
export type HexId = string;
export type Point = { readonly x: number; readonly y: number };
export type Position = { readonly column: number; readonly row: number };

const SQRT3 = Math.sqrt(3);
const HEX_ID = /^(-?(?:0|[1-9]\d{0,3})),(-?(?:0|[1-9]\d{0,3}))$/;
/** `& 1` is also right for negative rows, so that a map can grow on every side later. */
const isOdd = (row: number) => (row & 1) === 1;

export const hexId = (column: number, row: number): HexId => `${column},${row}`;

export function parseHex(id: string): Position | null {
    const match = HEX_ID.exec(id);
    if (!match || match[1] === "-0" || match[2] === "-0") return null;
    return {column: Number(match[1]), row: Number(match[2])};
}

function position(id: HexId): Position {
    const parsed = parseHex(id);
    if (!parsed) throw new Error(`Not a hex: ${id}`);
    return parsed;
}

export function hexCenter(id: HexId): Point {
    const {column, row} = position(id);
    return {x: SQRT3 * (column + (isOdd(row) ? 0.5 : 0)), y: 1.5 * row};
}

/** The six corners around (0, 0), clockwise from the top. Side `i` lies between corners `i` and `i + 1`. */
export const HEX_CORNERS: readonly Point[] = Array.from({length: 6}, (_, index) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return {x: Math.cos(angle), y: Math.sin(angle)};
});

/** The neighbors in the order of the sides: north-east, east, south-east, south-west, west, north-west. */
export function neighbors(id: HexId): HexId[] {
    const {column, row} = position(id);
    const right = isOdd(row) ? 1 : 0;
    return [
        hexId(column + right, row - 1), hexId(column + 1, row), hexId(column + right, row + 1),
        hexId(column + right - 1, row + 1), hexId(column - 1, row), hexId(column + right - 1, row - 1),
    ];
}

type Axial = { q: number; r: number };
const toAxial = ({column, row}: Position): Axial => ({q: column - (row - (row & 1)) / 2, r: row});

function round({q, r}: Axial): HexId {
    const s = -q - r;
    let [rq, rr] = [Math.round(q), Math.round(r)];
    const rs = Math.round(s);
    const [dq, dr, ds] = [Math.abs(rq - q), Math.abs(rr - r), Math.abs(rs - s)];
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    // Adding 0 turns -0 into 0.
    return hexId(rq + (rr - (rr & 1)) / 2 + 0, rr + 0);
}

export function hexAt({x, y}: Point): HexId {
    const r = y / 1.5;
    return round({q: x / SQRT3 - r / 2, r});
}

export function distance(from: HexId, to: HexId): number {
    const [a, b] = [toAxial(position(from)), toAxial(position(to))];
    return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
}

/**
 * The hexes on the straight line between two hexes, including both. Each one is a neighbor of the next.
 * Where the line runs exactly between two hexes, `side` decides: 1 for the right one, -1 for the left one.
 */
export function hexLine(from: HexId, to: HexId, side: 1 | -1 = 1): HexId[] {
    const steps = distance(from, to);
    if (!steps) return [from];
    const [a, b] = [toAxial(position(from)), toAxial(position(to))];
    return Array.from({length: steps + 1}, (_, step) => round({
        q: a.q + side * 1e-6 + ((b.q - a.q) * step) / steps,
        r: a.r + 1e-7 + ((b.r - a.r) * step) / steps,
    }));
}
