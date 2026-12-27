import {applyChanges, type Change, createMap, hexLine, type HexMapData, type LocationIcon, type Terrain} from "@robertrug/hexmap/core";
import type {MarkerChoice} from "@robertrug/hexmap";

/** An invented region. One letter for each hex. */
const ROWS = [
    "sssssppffffffhhmmmmmmhh.......",
    "ssssspppffffffhhmmmmmmhhh.....",
    "sssssppppffffhhhmmmmmmmhhh....",
    "sssspppppfffffhhhmmmmmhhhhh...",
    "ssssppppppffffphhhhmmhhhhhhh..",
    "sssppppppppfffpphhhhhhhhphhhh.",
    "sssppwwppppppppppphhhhppppphhh",
    "ssswwwwpppppppllllphpppppppphh",
    "sssswwwwppppplllllpppppppppppp",
    "sssswwppppppppllllpppffppppppp",
    "sssspppppppppppllppppfffpppddp",
    "sssppppphhppppppppppfffffppddd",
    "sssspppphhhpppppppppffffppdddd",
    "ssssspphhmhhppppppppfffppddddd",
    "sssssspphmmhhpppppppppppdddddd",
    "ssssssppphmhppppsssppppppddddd",
    "sssssspppphhppssssssppppdddddd",
    "sssssssppppppsssssssssppppdddd",
    "ssssssssspppsssssssssssspppddd",
    "ssssssssssssssssssssssssssspdd",
];
const TERRAIN: Readonly<Record<string, Terrain>> = {p: "plains", f: "forest", h: "hills", m: "mountains", w: "swamp", d: "desert", l: "lake", s: "sea"};

/** Goes straight from one hex to the next. */
const path = (...hexes: string[]) => hexes.slice(1).flatMap((hex, index) => hexLine(hexes[index]!, hex).slice(index ? 1 : 0));
const river = (...hexes: string[]): Change[] => path(...hexes).slice(1).map((to, index) => ({type: "river", from: path(...hexes)[index]!, to, present: true}));
const location = (id: string, hex: string, icon: LocationIcon, label: string): Change =>
    ({type: "marker", marker: {id, type: "location", hex, icon, label}});

const GROUP = {id: "group", type: "group", label: "The Lantern Company", color: "#a3214a"} as const;
const ARIA = {id: "aria", type: "player", label: "Aria Fenn", color: "#5b3f9e"} as const;

/** What an app would offer from its own data: travelers, and locations that are not on the map yet. */
export const CHOICES: readonly MarkerChoice[] = [
    GROUP,
    ARIA,
    {id: "borin", type: "player", label: "Borin", color: "#8a4b12"},
    {id: "selwyn", type: "player", label: "Selwyn Oke", color: "#0f6a5b"},
    {id: "ashford", type: "location", label: "Ashford", icon: "village"},
    {id: "deepmaw", type: "location", label: "Deepmaw", icon: "cave"},
    {id: "ferns-rest", type: "location", label: "Fern's Rest", icon: "camp"},
    {id: "high-watch", type: "location", label: "High Watch", icon: "tower"},
    {id: "stagford", type: "location", label: "Stagford", icon: "bridge"},
    {id: "whitecliff", type: "location", label: "Whitecliff", icon: "castle"},
];

function drawSample(): HexMapData {
    const terrain: Change[] = ROWS.flatMap((row, y) => [...row].flatMap((letter, x): Change[] => TERRAIN[letter] ? [{type: "terrain", hex: `${x + 1},${y + 1}`, terrain: TERRAIN[letter]}] : []));
    const journey = path("6,4", "8,6", "11,8", "14,10", "14,12", "18,12", "21,9");
    return applyChanges(createMap(30, 20), [
        ...terrain,
        ...river("19,2", "18,5", "17,6", "17,8"),
        ...river("14,9", "11,9", "9,8", "7,9", "4,9"),
        ...river("24,4", "23,6", "24,9", "20,12", "18,14", "18,16"),
        ...river("10,14", "12,15", "13,17", "15,17"),
        location("gullhaven", "6,4", "harbor", "Gullhaven"),
        location("reedwatch", "8,6", "village", "Reedwatch"),
        location("mirefort", "6,8", "ruin", "Mirefort"),
        location("lakeholm", "14,10", "city", "Lakeholm"),
        location("oldbridge", "20,12", "bridge", "Old Bridge"),
        location("cinderdeep", "20,3", "mine", "Cinderdeep"),
        location("owlgate", "12,3", "camp", "Owl Camp"),
        location("saltspire", "27,14", "temple", "Saltspire"),
        location("crowstead", "10,16", "castle", "Crowstead"),
        {type: "marker", marker: {...GROUP, hex: journey[0]!, journey: []}},
        ...journey.slice(1).map((hex): Change => ({type: "move", id: "group", hex})),
        {type: "marker", marker: {...ARIA, hex: "23,12", journey: []}},
    ]);
}

export const sampleMap = drawSample();
