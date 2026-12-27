import {Fragment, memo} from "react";
import {
    allHexes, HEX_CORNERS, hexCenter, hexId, type HexId, isOnMap, type Marker, neighbors, parseHex, type Point, type Terrain, type TravelerMarker,
} from "../core/index.ts";
import {LOCATION_SYMBOLS, TERRAIN_SYMBOLS} from "./icons.tsx";

type Size = { readonly columns: number; readonly rows: number };
type Terrains = Readonly<Record<HexId, Terrain>>;

const n = (value: number) => Number(value.toFixed(3));
const at = ({x, y}: Point) => `${n(x)} ${n(y)}`;
export const HEX_PATH = `M${HEX_CORNERS.map(at).join("L")}Z`;
const isWater = (terrain: Terrain | undefined) => terrain === "lake" || terrain === "sea";

/** Symbols of half of the hexes are mirrored, so that large areas look drawn and not printed. */
function isMirrored(id: HexId) {
    const {column, row} = parseHex(id)!;
    return ((column * 7 + row * 13 + column * row) & 3) < 2;
}

export function TerrainSymbol({terrain}: { readonly terrain: Terrain }) {
    const {fill, line} = TERRAIN_SYMBOLS[terrain];
    return <>{fill ? <path className="hexmap-symbol-fill" d={fill}/> : null}{line ? <path className="hexmap-symbol-line" d={line}/> : null}</>;
}

/** The symbol of one hex. The ground below it belongs to the row. */
const Hex = memo(function Hex({id, terrain}: { readonly id: HexId; readonly terrain: Terrain }) {
    const {x, y} = hexCenter(id);
    return <g className={`hexmap-hex hexmap-${terrain}`} transform={`translate(${n(x)} ${n(y)})${isMirrored(id) ? " scale(-1 1)" : ""}`}><TerrainSymbol terrain={terrain}/></g>;
});

const groundAt = (id: HexId) => {
    const {x, y} = hexCenter(id);
    return `M${HEX_CORNERS.map((corner) => at({x: x + corner.x, y: y + corner.y})).join("L")}Z`;
};

/**
 * One row, with a single shape for all hexes of the same terrain. A map has thousands of hexes, and
 * the browser walks through every element for each change. `kinds` is one string, so that only
 * the rows that changed are drawn again.
 */
const Row = memo(function Row({kinds, row}: { readonly kinds: string; readonly row: number }) {
    const terrains = kinds.split(",") as (Terrain | "")[];
    const grounds = new Map<string, string>();
    terrains.forEach((terrain, index) => {
        const kind = terrain || "unexplored";
        grounds.set(kind, (grounds.get(kind) ?? "") + groundAt(hexId(index + 1, row)));
    });
    return <g>
        {[...grounds].map(([kind, path]) => <g className={`hexmap-${kind}`} key={kind}><path className="hexmap-ground" d={path}/></g>)}
        {terrains.map((terrain, index) => terrain ? <Hex id={hexId(index + 1, row)} key={index} terrain={terrain}/> : null)}
    </g>;
});

export const TerrainLayer = memo(function TerrainLayer({columns, rows, terrain}: Size & { readonly terrain: Terrains }) {
    return <g>{Array.from({length: rows}, (_, index) => {
        const row = index + 1;
        return <Row key={row} kinds={Array.from({length: columns}, (_, column) => terrain[hexId(column + 1, row)] ?? "").join(",")} row={row}/>;
    })}</g>;
});

export const CoastLayer = memo(function CoastLayer({columns, rows, terrain}: Size & { readonly terrain: Terrains }) {
    let path = "";
    for (const [id, kind] of Object.entries(terrain)) {
        if (!isWater(kind)) continue;
        const center = hexCenter(id);
        neighbors(id).forEach((neighbor, side) => {
            if (isWater(terrain[neighbor]) || !isOnMap({columns, rows}, neighbor)) return;
            const [a, b] = [HEX_CORNERS[side]!, HEX_CORNERS[(side + 1) % 6]!];
            path += `M${at({x: center.x + a.x, y: center.y + a.y})}L${at({x: center.x + b.x, y: center.y + b.y})}`;
        });
    }
    return <path className="hexmap-coast" d={path}/>;
});

const middle = (a: Point, b: Point) => ({x: (a.x + b.x) / 2, y: (a.y + b.y) / 2});

export const RiverLayer = memo(function RiverLayer({rivers, terrain}: { readonly rivers: readonly string[]; readonly terrain: Terrains }) {
    const connections = new Map<HexId, HexId[]>();
    for (const river of rivers) {
        const [from, to] = river.split("/") as [HexId, HexId];
        connections.set(from, [...connections.get(from) ?? [], to]);
        connections.set(to, [...connections.get(to) ?? [], from]);
    }
    let path = "";
    for (const [id, others] of connections) {
        // A river ends at the shore.
        if (isWater(terrain[id])) continue;
        const center = hexCenter(id);
        const sides = others.map((other) => middle(center, hexCenter(other)));
        if (sides.length === 2) path += `M${at(sides[0]!)}Q${at(center)} ${at(sides[1]!)}`;
        else for (const side of sides) path += `M${at(center)}L${at(side)}`;
    }
    return <><path className="hexmap-river-bank" d={path}/><path className="hexmap-river" d={path}/></>;
});

export const NumberLayer = memo(function NumberLayer({columns, rows}: Size) {
    return <g className="hexmap-numbers">{allHexes({columns, rows}).map((id) => {
        const {x, y} = hexCenter(id);
        return <text key={id} x={n(x)} y={n(y - 0.62)}>{id}</text>;
    })}</g>;
});

export const JourneyLayer = memo(function JourneyLayer({markers}: { readonly markers: readonly Marker[] }) {
    return <g>{markers.map((marker) => {
        if (marker.type === "location" || !marker.journey.length) return null;
        const path = `M${[...marker.journey, marker.hex].map((hex) => at(hexCenter(hex))).join("L")}`;
        return <Fragment key={marker.id}><path className="hexmap-journey-halo" d={path}/><path className="hexmap-journey" d={path} stroke={marker.color}/></Fragment>;
    })}</g>;
});

/** Two letters: of the first two words, or the first two of the only word. */
export function initials(label: string) {
    const words = label.trim().split(/\s+/);
    const letters = words.length > 1 ? words.slice(0, 2).map((word) => [...word][0]) : [...words[0]!].slice(0, 2);
    return letters.join("");
}

function textOn(color: string) {
    const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16)) as [number, number, number];
    return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#14202b" : "#ffffff";
}

export function TravelerIcon({marker}: { readonly marker: Pick<TravelerMarker, "type" | "label" | "color"> }) {
    return <>
        {marker.type === "group"
            ? <path className="hexmap-traveler" d="M0-.62L.56-.36V.1Q.5.46 0 .68Q-.5.46-.56.1V-.36Z" fill={marker.color}/>
            : <circle className="hexmap-traveler" fill={marker.color} r=".52"/>}
        <text className="hexmap-initials" fill={textOn(marker.color)} y=".17">{initials(marker.label)}</text>
    </>;
}

/** Where the markers of one hex go, and how large they are. */
const SPOTS: Readonly<Record<number, readonly [number, number, number][]>> = {
    1: [[0, 0, 1]],
    2: [[-0.4, 0, 0.72], [0.4, 0, 0.72]],
    3: [[-0.38, -0.28, 0.62], [0.38, -0.28, 0.62], [0, 0.36, 0.62]],
};

export const MarkerLayer = memo(function MarkerLayer({markers}: { readonly markers: readonly Marker[] }) {
    const byHex = new Map<HexId, Marker[]>();
    for (const marker of markers) byHex.set(marker.hex, [...byHex.get(marker.hex) ?? [], marker]);
    return <g>{[...byHex].map(([hex, here]) => {
        const {x, y} = hexCenter(hex);
        const shown = here.length > 3 ? here.slice(0, 2) : here;
        const spots = SPOTS[Math.min(here.length, 3)]!;
        const location = here.find(({type}) => type === "location");
        return <g data-hex={hex} key={hex} transform={`translate(${n(x)} ${n(y)})`}>
            {shown.map((marker, index) => {
                const [dx, dy, scale] = spots[index]!;
                return <g key={marker.id} transform={`translate(${dx} ${dy}) scale(${scale})`}>
                    {marker.type === "location"
                        ? <><circle className="hexmap-location" r=".56"/><path className="hexmap-location-symbol" d={LOCATION_SYMBOLS[marker.icon]}/></>
                        : <TravelerIcon marker={marker}/>}
                </g>;
            })}
            {here.length > 3 ? <g transform="translate(0 .36) scale(.62)"><circle className="hexmap-location" r=".52"/><text className="hexmap-initials hexmap-more" y=".17">+{here.length - 2}</text></g> : null}
            {location ? <text className="hexmap-label" y="1.12">{location.label}</text> : null}
        </g>;
    })}</g>;
});
