import type {LocationIcon, Terrain} from "../core/index.ts";

export type Tool = "select" | "terrain" | "river" | "location" | "player" | "eraser";

/** Every text a player sees or hears. The app passes them in, so that it can translate them. */
export type HexMapTexts = {
    readonly map: string;
    /** Read out when the map gets the focus. */
    readonly keyboardHelp: string;
    readonly tools: Readonly<Record<Tool, string>>;
    /** One short sentence for each tool on how to use it. */
    readonly toolHelp: Readonly<Record<Tool, string>>;
    readonly terrain: Readonly<Record<Terrain | "unexplored", string>>;
    readonly icons: Readonly<Record<LocationIcon, string>>;
    readonly undo: string;
    readonly redo: string;
    readonly zoomIn: string;
    readonly zoomOut: string;
    readonly showWholeMap: string;
    readonly hexNumbers: string;
    readonly journeys: string;
    readonly name: string;
    /** For the locations that the app offers. */
    readonly offeredLocations: string;
    readonly searchLocations: string;
    readonly newLocation: string;
    readonly noLocationFound: string;
    readonly hex: (hex: string) => string;
    readonly river: string;
    readonly close: string;
    readonly move: string;
    readonly moveHelp: (label: string) => string;
    readonly remove: string;
    readonly removeLastStep: string;
    readonly steps: (count: number) => string;
    readonly markers: (count: number) => string;
};
