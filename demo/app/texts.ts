import type {HexMapTexts} from "@robertrug/hexmap";

export const texts: HexMapTexts = {
    map: "Hex map",
    keyboardHelp: "Use the arrow keys to go from hex to hex, Enter to use the chosen tool, plus and minus to zoom, and Escape to stop.",
    tools: {select: "Select", terrain: "Terrain", river: "River", location: "Location", player: "Travelers", eraser: "Eraser"},
    toolHelp: {
        select: "Click a hex to see what is there. Drag an icon to move it, or drag the map.",
        terrain: "Click a hex or drag across several to fill them.",
        river: "Drag from hex to hex. The river follows.",
        location: "Name it, choose an icon and click a hex.",
        player: "Choose who travels, then click the next hex of their journey.",
        eraser: "Removes icons first, then rivers, then terrain.",
    },
    terrain: {
        plains: "Plains", forest: "Forest", hills: "Hills", mountains: "Mountains", swamp: "Swamp", desert: "Desert", lake: "Lake", sea: "Sea", unexplored: "Unexplored",
    },
    icons: {
        city: "City", village: "Village", castle: "Castle", ruin: "Ruin", cave: "Cave", camp: "Camp", temple: "Temple", tower: "Tower", mine: "Mine", bridge: "Bridge", harbor: "Harbor",
    },
    undo: "Undo",
    redo: "Redo",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    showWholeMap: "Show the whole map",
    hexNumbers: "Hex numbers",
    journeys: "Journeys",
    name: "Name",
    hex: (hex) => `Hex ${hex}`,
    river: "River",
    close: "Close",
    move: "Move",
    moveHelp: (label) => `Choose the hex for ${label}. Press Escape to leave it where it is.`,
    remove: "Remove",
    removeLastStep: "Remove last step",
    steps: (count) => count === 0 ? "No steps yet" : count === 1 ? "1 step so far" : `${count} steps so far`,
    markers: (count) => `On this map (${count})`,
};
