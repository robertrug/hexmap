import type {LocationIcon, Terrain} from "../core/index.ts";
import type {Tool} from "./texts.ts";

/** All symbols are drawn for this package. Units of the hex radius, around (0, 0). */
export const TERRAIN_SYMBOLS: Readonly<Record<Terrain, { readonly fill?: string; readonly line?: string }>> = {
    plains: {line: "M-.42-.08l.05-.16M-.34-.08v-.2M-.26-.08l-.05-.16M.2-.3l.05-.16M.28-.3v-.2M.36-.3l-.05-.16M.02.42l.05-.16M.1.42v-.2M.18.42l-.05-.16"},
    forest: {
        fill: "M-.36-.5L-.14.02H-.58ZM.26-.62L.5-.06H.02ZM-.04-.08L.22.5H-.3ZM.52.06L.7.48H.34ZM-.54.16L-.36.56H-.72Z",
    },
    hills: {line: "M-.66.02q.28-.5.58 0M.04-.14q.28-.5.58 0M-.34.5q.32-.56.66 0"},
    mountains: {
        line: "M-.68.4L-.2-.56L.16.12M-.02.42L.34-.24L.68.4",
        fill: "M-.2-.56L.16.12L.06.3L-.12.06L-.06-.14ZM.34-.24L.68.4H.42L.34.12Z",
    },
    swamp: {line: "M-.6.02h.42M-.1.02h.2M-.4.02v-.26M-.5.02l-.06-.2M-.3.02l.06-.2M-.12.44h.6M.18.44v-.28M.08.44l-.06-.2M.28.44l.06-.2M.24-.34h.36"},
    desert: {line: "M-.62.1q.34-.34.62-.04q.2.16.42.04M-.2.46q.3-.26.58-.02M-.1-.36h.01M.24-.44h.01M.46-.2h.01M-.4-.3h.01"},
    lake: {line: "M-.36.04q.12-.14.24 0t.24 0t.24 0"},
    sea: {line: "M-.62-.22q.12-.16.24 0t.24 0t.24 0M-.1.3q.12-.16.24 0t.24 0t.24 0"},
};

export const LOCATION_SYMBOLS: Readonly<Record<LocationIcon, string>> = {
    city: "M-.4.34V-.06H-.2V-.3L-.08-.44L.04-.3V-.06H.12V-.2H.4V.34ZM-.14-.2v.14h.12v-.14ZM.2-.08v.12h.12v-.12Z",
    village: "M-.42.3V.02L-.2-.2L.02.02V.3ZM.1.3V-.04L.02-.12L.2-.3L.44-.06V.3Z",
    castle: "M-.4.34V-.36H-.26V-.24H-.14V-.36H-.0V-.1H.12V-.36H.26V-.24H.3V-.36H.42V.34H.12V.14Q.02.0-.08.14V.34Z",
    ruin: "M-.42.34V.24H-.34V-.3L-.24-.2L-.16-.34V.24H-.02V-.02L.08-.1V.24H.2V-.22L.3-.12L.38-.18V.24H.44V.34Z",
    cave: "M-.46.34Q-.42-.36 0-.38Q.42-.36.46.34H.2Q.2-.06 0-.06Q-.2-.06-.2.34Z",
    camp: "M0-.36L.44.34H.1L0 .06L-.1.34H-.44Z",
    temple: "M0-.42L.44-.18V-.1H-.44V-.18ZM-.36-.04h.12v.26h-.12ZM-.06-.04h.12v.26h-.12ZM.24-.04h.12v.26h-.12ZM-.44.26h.88v.1h-.88Z",
    tower: "M-.24-.42h.12v.1h.08v-.1h.08v.1h.08v-.1h.12v.24l-.08.08v.46h-.32v-.46l-.08-.08Z",
    mine: "M-.38-.2Q0-.52.38-.2L.32-.12Q.18-.24.07-.26V.38H-.07V-.26Q-.18-.24-.32-.12Z",
    bridge: "M-.46-.1Q0-.42.46-.1V.24H.3Q.3-.0 .16-.0T.04.24H-.04Q-.04-.0-.16-.0T-.3.24H-.46Z",
    harbor: "M-.05-.2V.22Q-.26.2-.28 0L-.42.1Q-.36.4 0 .42Q.36.4.42.1L.28 0Q.26.2.05.22V-.2Q.14-.24.14-.32A.14.14 0 1 0-.14-.32Q-.14-.24-.05-.2Z",
};

const TOOL_LINES: Readonly<Record<Tool | "undo" | "redo" | "in" | "out" | "all" | "close", string>> = {
    select: "M6 3.5l12 9.5-5.6.7 3 5.6-2.4 1.2-2.9-5.7L6 18.5z",
    terrain: "M3 19l6-12 4 7 2-3 6 8z",
    river: "M7 3c7 4-3 7 3 10s7 3 5 8",
    location: "M12 21c-4-5-6-8-6-11a6 6 0 0 1 12 0c0 3-2 6-6 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
    player: "M12 11a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2zM5 20.5c0-4 3-6.5 7-6.5s7 2.500 7 6.500z",
    eraser: "M9 19.500l-5-5L14 4.500l6 6-9 9zM9 9.500l6 6M9 19.500h11",
    undo: "M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-4",
    redo: "M16 5l4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h4",
    in: "M12 5v14M5 12h14",
    out: "M5 12h14",
    all: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
    close: "M6 6l12 12M18 6L6 18",
};

export function ToolIcon({name}: { readonly name: keyof typeof TOOL_LINES }) {
    return <svg aria-hidden="true" className="hexmap-tool-icon" viewBox="0 0 24 24"><path d={TOOL_LINES[name]}/></svg>;
}
