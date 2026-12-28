import {
    allHexes, applyChanges, type Change, cleanLabel, distance, type HexId, type HexMapData, isOnMap, LIMITS, type Marker, type MarkerChoice, neighbors,
    parseHex, pathOnMap, riverId, terrainAt, type TravelerMarker, validateChanges,
} from "../core/index.ts";
import {closest, findHex, findMarker, Problem, quote, sameName} from "./places.ts";
import {type Area, type Command, editSchema, findProblem, type Spot} from "./schema.ts";

export type AgentOptions = {
    /** What the app offers, the same as for `HexMap`. */
    readonly choices?: readonly MarkerChoice[];
    /** For new locations. A random UUID if missing. */
    readonly newId?: () => string;
};
export type CommandResult =
    | { readonly ok: true; readonly changes: Change[]; readonly map: HexMapData; readonly report: string }
    | { readonly ok: false; readonly report: string };

type Step = { readonly changes: readonly Change[]; readonly report: string };

const hexes = (number: number) => `${number} ${number === 1 ? "hex" : "hexes"}`;

function pathThrough(map: HexMapData, spots: readonly Spot[]): HexId[] {
    const ends = spots.map((spot) => findHex(map, spot));
    return ends.flatMap((hex, index) => index ? pathOnMap(map, ends[index - 1]!, hex).slice(1) : [hex]);
}

function hexesIn(map: HexMapData, area: Area): HexId[] {
    if ("hexes" in area) return [...new Set(area.hexes.map((spot) => findHex(map, spot)))];
    if ("around" in area) {
        const center = findHex(map, area.around);
        return allHexes(map).filter((hex) => distance(center, hex) <= area.radius);
    }
    if ("from" in area) {
        const [a, b] = [parseHex(findHex(map, area.from))!, parseHex(findHex(map, area.to))!];
        const between = (value: number, one: number, other: number) => value >= Math.min(one, other) && value <= Math.max(one, other);
        return allHexes(map).filter((hex) => {
            const {column, row} = parseHex(hex)!;
            return between(column, a.column, b.column) && between(row, a.row, b.row);
        });
    }
    if ("connected" in area) {
        const start = findHex(map, area.connected);
        const found = new Set([start]);
        for (const hex of found) for (const other of neighbors(hex)) if (isOnMap(map, other) && terrainAt(map, other) === terrainAt(map, start)) found.add(other);
        return [...found];
    }
    const path = pathThrough(map, area.through);
    const width = area.width ?? 1;
    const reach = Math.floor((width - 1) / 2);
    const inside = allHexes(map).filter((hex) => path.some((middle) => distance(middle, hex) <= reach));
    // An even width has no middle, so the last row goes to the east and south-east.
    const side = width % 2 ? [] : inside.flatMap((hex) => neighbors(hex).slice(1, 3)).filter((hex) => isOnMap(map, hex));
    return [...new Set([...inside, ...side])];
}

function fill(map: HexMapData, command: Extract<Command, { do: "fill" }>): Step {
    const inside = hexesIn(map, command.area);
    const different = inside.filter((hex) => terrainAt(map, hex) !== command.terrain);
    const free = command.replace ? different : different.filter((hex) => !terrainAt(map, hex));
    const kept = different.length - free.length;
    return {
        changes: free.map((hex) => ({type: "terrain", hex, terrain: command.terrain})),
        report: [
            `${command.terrain ?? "unexplored"}: ${hexes(free.length)} changed.`,
            ...(inside.length > different.length ? [`${hexes(inside.length - different.length)} had it before.`] : []),
            ...(kept ? [`${hexes(kept)} already had other terrain and stayed as they were. Use "replace": true to change them.`] : []),
        ].join(" "),
    };
}

function river(map: HexMapData, spots: readonly Spot[], present: boolean): Step {
    const path = pathThrough(map, spots);
    const changes: Change[] = path.slice(1).map((to, index) => ({type: "river", from: path[index]!, to, present}));
    const effective = changes.filter((change) => change.type === "river" && change.from !== change.to && map.rivers.includes(riverId(change.from, change.to)) !== present);
    if (path.length < 2) throw new Problem("A river needs two different hexes.");
    if (!effective.length && !present) throw new Problem(`There is no river from ${path[0]} to ${path.at(-1)}. Use read_map to see where the rivers are.`);
    const end = terrainAt(map, path.at(-1)!);
    const ends = end === "sea" || end === "lake" ? `It ends in the ${end}.` : `It ends on ${end ?? "unexplored land"}, not in water.`;
    return {changes: effective, report: present ? `River: ${effective.length} new connections from ${path[0]} to ${path.at(-1)}. ${ends}` : `River: ${effective.length} connections removed.`};
}

/** Checks that a name is free, because later commands use it to find what is meant. */
function freeName(map: HexMapData, name: string, except?: Marker) {
    if (parseHex(name.replaceAll(/\s/g, ""))) throw new Problem(`${quote(name)} looks like a hex. Choose another name.`);
    const taken = map.markers.find((marker) => marker !== except && sameName(marker.label, name));
    if (taken) throw new Problem(`${quote(taken.label)} is already on the map, at ${taken.hex}. Choose another name, or use move.`);
}

function freeHex(map: HexMapData, hex: HexId, except?: Marker) {
    const other = map.markers.find((marker) => marker !== except && marker.type === "location" && marker.hex === hex);
    if (other) throw new Problem(`On ${hex} is already ${quote(other.label)}. Choose another hex.`);
}

function findTraveler(map: HexMapData, who: string, choices: readonly MarkerChoice[]): TravelerMarker | { readonly offered: Extract<MarkerChoice, { color: string }> } {
    const travelers = map.markers.filter((marker): marker is TravelerMarker => marker.type !== "location");
    if (travelers.some(({label}) => sameName(label, who))) return findMarker(map, who, travelers) as TravelerMarker;
    const offered = choices.filter((choice) => choice.type !== "location" && !map.markers.some(({id}) => id === choice.id)) as Extract<MarkerChoice, { color: string }>[];
    const choice = offered.find(({label}) => sameName(label, who));
    if (choice) return {offered: choice};
    if (map.markers.some(({label}) => sameName(label, who))) throw new Problem(`${quote(who)} is a location and can't travel.`);
    const names = [...travelers, ...offered].map(({label}) => label);
    const suggestion = closest(who, names);
    throw new Problem(`There is no traveler ${quote(who)}.${suggestion ? ` Did you mean ${quote(suggestion)}?` : names.length ? ` Travelers are ${names.map(quote).join(", ")}.` : " This map has no travelers."}`);
}

function run(map: HexMapData, command: Command, {choices = [], newId = () => crypto.randomUUID()}: AgentOptions): Step {
    switch (command.do) {
        case "fill":
            return fill(map, command);
        case "river":
        case "remove-river":
            return river(map, command.through, command.do === "river");
        case "add": {
            const name = cleanLabel(command.name);
            freeName(map, name);
            const hex = findHex(map, command.at);
            freeHex(map, hex);
            const choice = choices.find((other): other is Extract<MarkerChoice, { icon: string }> => other.type === "location" && sameName(other.label, name));
            if (choice && map.markers.some(({id}) => id === choice.id)) throw new Problem(`${quote(choice.label)} is already on the map under another name. Use move.`);
            const marker: Marker = choice ? {...choice, hex} : {id: newId(), type: "location", hex, label: name, icon: command.icon};
            return {changes: [{type: "marker", marker}], report: `${quote(marker.label)} (${(marker as { icon: string }).icon}) is at ${hex}.`};
        }
        case "rename": {
            const marker = findMarker(map, command.what);
            const name = cleanLabel(command.name);
            freeName(map, name, marker);
            return {changes: [{type: "marker", marker: {...marker, label: name}}], report: `${quote(marker.label)} is now called ${quote(name)}.`};
        }
        case "change-icon": {
            const marker = findMarker(map, command.what);
            if (marker.type !== "location") throw new Problem(`${quote(marker.label)} is a traveler. Only locations have an icon.`);
            const changes: Change[] = marker.icon === command.icon ? [] : [{type: "marker", marker: {...marker, icon: command.icon}}];
            return {changes, report: `${quote(marker.label)} is now shown as ${command.icon}.`};
        }
        case "move": {
            const marker = findMarker(map, command.what);
            const hex = findHex(map, command.to);
            if (marker.type === "location") freeHex(map, hex, marker);
            return {changes: marker.hex === hex ? [] : [{type: "marker", marker: {...marker, hex}}], report: `${quote(marker.label)} is now at ${hex}.`};
        }
        case "remove": {
            const marker = findMarker(map, command.what);
            return {changes: [{type: "remove-marker", id: marker.id}], report: `${quote(marker.label)} is removed.`};
        }
        case "travel": {
            const traveler = findTraveler(map, command.who, choices);
            const stops = command.through.map((spot) => findHex(map, spot));
            const changes: Change[] = [];
            let at = "offered" in traveler ? null : traveler.hex;
            const {id, label} = "offered" in traveler ? traveler.offered : traveler;
            for (const hex of stops) {
                if (at === null && "offered" in traveler) changes.push({type: "marker", marker: {...traveler.offered, hex, journey: []}});
                else if (at !== hex) changes.push({type: "move", id, hex});
                at = hex;
            }
            const steps = changes.filter(({type}) => type === "move").length;
            return {changes, report: `${quote(label)} is now at ${at}, with ${steps} new ${steps === 1 ? "step" : "steps"}.`};
        }
        case "undo-step": {
            const traveler = findTraveler(map, command.who, choices);
            if ("offered" in traveler || !traveler.journey.length) throw new Problem(`${quote(command.who)} has no steps to take back.`);
            return {changes: [{type: "remove-step", id: traveler.id}], report: `${quote(traveler.label)} is back at ${traveler.journey.at(-1)}.`};
        }
    }
}

/**
 * Turns commands into changes. Either all commands work or none. The app saves the changes like
 * a drawing by hand, and checks them again with `validateChanges` on its server.
 */
export function runCommands(map: HexMapData, input: unknown, options: AgentOptions = {}): CommandResult {
    const wrong = findProblem(editSchema, {commands: input});
    if (wrong) return {ok: false, report: `Nothing was changed. ${wrong}`};
    const changes: Change[] = [];
    const reports: string[] = [];
    let current = map;
    for (const [index, command] of (input as Command[]).entries()) {
        const failed = (message: string): CommandResult => ({ok: false, report: `Nothing was changed. Command ${index + 1}: ${message}`});
        try {
            const step = run(current, command, options);
            const checked = validateChanges(current, step.changes);
            if (!checked.ok) return failed(checked.problems[0]!.message);
            if (changes.length + checked.changes.length > LIMITS.changes) return failed(`one call can make up to ${LIMITS.changes} changes. Do the rest in another call.`);
            changes.push(...checked.changes);
            current = applyChanges(current, checked.changes);
            reports.push(step.report);
        } catch (error) {
            if (error instanceof Problem) return failed(error.message);
            throw error;
        }
    }
    const total = `${changes.length} ${changes.length === 1 ? "change" : "changes"}`;
    return {ok: true, changes, map: current, report: [changes.length ? `Done, ${total}.` : "Nothing had to be changed.", ...reports.map((report, index) => `${index + 1}. ${report}`)].join("\n")};
}
