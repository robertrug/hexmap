import {LIMITS, LOCATION_ICONS, TERRAINS} from "../core/index.ts";

/** The part of JSON Schema that the tools need. Every AI service understands it. */
export type Schema = {
    readonly type?: "object" | "array" | "string" | "integer" | "boolean" | "null";
    readonly description?: string;
    readonly enum?: readonly (string | null)[];
    readonly properties?: Readonly<Record<string, Schema>>;
    readonly required?: readonly string[];
    readonly additionalProperties?: false;
    readonly items?: Schema;
    readonly anyOf?: readonly Schema[];
    readonly minItems?: number;
    readonly maxItems?: number;
    readonly minimum?: number;
    readonly maximum?: number;
    readonly minLength?: number;
    readonly maxLength?: number;
};

export const DIRECTIONS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"] as const;
export type Direction = typeof DIRECTIONS[number];
export type Spot = string | { readonly from: string; readonly go: Direction; readonly hexes: number };
export type Area =
    | { readonly hexes: readonly Spot[] }
    | { readonly around: Spot; readonly radius: number }
    | { readonly from: Spot; readonly to: Spot }
    | { readonly through: readonly Spot[]; readonly width?: number }
    | { readonly connected: Spot };
export type Command =
    | { readonly do: "fill"; readonly terrain: typeof TERRAINS[number] | null; readonly area: Area; readonly replace?: boolean }
    | { readonly do: "river" | "remove-river"; readonly through: readonly Spot[] }
    | { readonly do: "add"; readonly name: string; readonly icon: typeof LOCATION_ICONS[number]; readonly at: Spot }
    | { readonly do: "rename"; readonly what: string; readonly name: string }
    | { readonly do: "change-icon"; readonly what: string; readonly icon: typeof LOCATION_ICONS[number] }
    | { readonly do: "move"; readonly what: string; readonly to: Spot }
    | { readonly do: "remove"; readonly what: string }
    | { readonly do: "travel"; readonly who: string; readonly through: readonly Spot[] }
    | { readonly do: "undo-step"; readonly who: string };

export const MAX_COMMANDS = 50;

const object = (properties: Record<string, Schema>, optional: readonly string[] = [], description?: string): Schema => ({
    type: "object", ...(description ? {description} : {}), properties,
    required: Object.keys(properties).filter((key) => !optional.includes(key)), additionalProperties: false,
});
const name = (description: string): Schema => ({type: "string", minLength: 1, maxLength: LIMITS.label, description});
const spot: Schema = {
    description: "A hex such as \"14,10\", the name of something on the map such as \"Lakeholm\", or a direction from one of them.",
    anyOf: [
        {type: "string", minLength: 1, maxLength: LIMITS.label},
        object({from: name("A hex or a name"), go: {type: "string", enum: DIRECTIONS}, hexes: {type: "integer", minimum: 1, maximum: LIMITS.columns}}),
    ],
};
const spots = (minItems: number, description: string): Schema => ({type: "array", items: spot, minItems, maxItems: 100, description});
const area: Schema = {
    description: "Which hexes",
    anyOf: [
        object({around: spot, radius: {type: "integer", minimum: 0, maximum: LIMITS.columns}}, [], "A circle"),
        object({connected: spot}, [], "All connected hexes with the same terrain as this one, for example a whole lake"),
        object({through: spots(1, "The path goes straight from one to the next"), width: {type: "integer", minimum: 1, maximum: 9, description: "In hexes, 1 if missing"}}, ["width"], "A path, for example a mountain range"),
        object({from: spot, to: spot}, [], "A rectangle between two corners"),
        object({hexes: {type: "array", items: spot, minItems: 1, maxItems: 500}}, [], "Single hexes. Prefer the other ways for large areas."),
    ],
};
const command = (kind: Command["do"], description: string, properties: Record<string, Schema>, optional: readonly string[] = []) =>
    object({do: {type: "string", enum: [kind]}, ...properties}, optional, description);

export const readSchema = object({
    around: {...spot, description: `Only the part around this spot. ${spot.description}`},
    radius: {type: "integer", minimum: 1, maximum: LIMITS.columns, description: "How far around, in hexes. 5 if missing"},
}, ["around", "radius"]);

export const editSchema = object({
    commands: {
        type: "array", minItems: 1, maxItems: MAX_COMMANDS, description: "Done in this order. Later ones can use what earlier ones added.",
        items: {
            anyOf: [
                command("fill", "Draw terrain. Hexes that already have terrain stay as they are unless replace is true.", {
                    terrain: {enum: [...TERRAINS, null], description: "null makes hexes unexplored again and needs replace"}, area, replace: {type: "boolean"},
                }, ["replace"]),
                command("river", "Draw a river", {through: spots(2, "From the source to the end. The river goes straight from one to the next.")}),
                command("remove-river", "Remove a part of a river", {through: spots(2, "Along the river. It goes straight from one to the next.")}),
                command("add", "Add a location. Use the name of a known location to add that one.", {name: name("Not used on the map yet"), icon: {type: "string", enum: LOCATION_ICONS}, at: spot}),
                command("rename", "Rename a location or traveler", {what: name("Its name now"), name: name("Its new name")}),
                command("change-icon", "Change what a location is, for example from a ruin to a castle. Don't remove it and add it again.", {what: name("Its name"), icon: {type: "string", enum: LOCATION_ICONS}}),
                command("move", "Correct the position of a location or traveler. This is not a step of a journey.", {what: name("Its name"), to: spot}),
                command("remove", "Remove a location, or a traveler with the journey", {what: name("Its name")}),
                command("travel", "The next steps of a journey. Travelers who are not on the map yet start at the first spot.", {who: name("The name of a traveler"), through: spots(1, "Where they go, in order")}),
                command("undo-step", "Take the last step of a journey back", {who: name("The name of a traveler")}),
            ],
        },
    },
});

const kindOf = (value: unknown) => value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value;
const oneOf = (values: readonly unknown[]) => values.map((value) => JSON.stringify(value)).join(", ");

/** Checks a value against a schema. Returns what is wrong in words, or null. The schemas are the only description of the input. */
export function findProblem(schema: Schema, value: unknown, path = ""): string | null {
    const here = path || "The input";
    if (schema.anyOf) {
        const isRecord = kindOf(value) === "object";
        // For commands and areas, the one that was meant gives the most useful message.
        const meant = isRecord ? schema.anyOf.filter(({properties}) => properties && (properties.do ? properties.do.enum?.[0] === (value as { do?: unknown }).do
            : Object.keys(value as object).some((key) => Object.hasOwn(properties, key)))) : schema.anyOf.filter(({type}) => type === kindOf(value));
        const problems = meant.map((option) => findProblem(option, value, path));
        if (problems.includes(null)) return null;
        if (problems.length) return problems.find((problem) => !problem?.includes("doesn't know")) ?? problems[0]!;
        const kinds = schema.anyOf.flatMap(({properties}) => properties?.do?.enum ?? []);
        if (kinds.length) return `${here} needs "do" with one of: ${oneOf(kinds)}.`;
        return `${here} needs one of: ${schema.anyOf.map(({properties, type}) => properties ? `{${Object.keys(properties).join(", ")}}` : `a ${type}`).join(" or ")}.`;
    }
    if (schema.type && kindOf(value) !== schema.type) return `${here} must be of the type ${schema.type}.`;
    if (schema.enum && !schema.enum.includes(value as string | null)) return `${here} must be one of: ${oneOf(schema.enum)}.`;
    if (typeof value === "string") {
        const length = value.trim().length;
        if (length < (schema.minLength ?? 0)) return `${here} is empty.`;
        if (value.length > (schema.maxLength ?? Infinity)) return `${here} is longer than ${schema.maxLength} characters.`;
    }
    if (typeof value === "number" && (value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) return `${here} must be from ${schema.minimum} to ${schema.maximum}.`;
    if (Array.isArray(value)) {
        if (value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? Infinity)) return `${here} needs ${schema.minItems ?? 0} to ${schema.maxItems} entries, but has ${value.length}.`;
        if (schema.items) for (const [index, item] of value.entries()) {
            const problem = findProblem(schema.items, item, path === "commands" ? `Command ${index + 1}` : `${here}[${index}]`);
            if (problem) return problem;
        }
    }
    if (schema.properties) {
        const record = value as Record<string, unknown>;
        const at = (key: string) => !path ? key : path.startsWith("Command") && !path.includes(":") ? `${path}: ${key}` : `${path}.${key}`;
        for (const key of schema.required ?? []) if (record[key] === undefined) return `${at(key)} is missing.`;
        for (const [key, item] of Object.entries(record)) {
            if (item === undefined) continue;
            if (!Object.hasOwn(schema.properties, key)) return `${here} doesn't know "${key.slice(0, 40)}". It takes: ${Object.keys(schema.properties).join(", ")}.`;
            const problem = findProblem(schema.properties[key]!, item, at(key));
            if (problem) return problem;
        }
    }
    return null;
}
