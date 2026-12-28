/**
 * A small MCP server with the two tools and one copy of the sample map. It exists only for `run.ts`.
 * After every call it writes the map and all calls so far to the file in HEXMAP_RESULT.
 */
import {writeFileSync} from "node:fs";
import {createInterface} from "node:readline";
import {CHOICES, sampleMap} from "../demo/app/sample-map.ts";
import {agentTools, runAgentTool} from "../src/agent/index.ts";
import {applyChanges, validateChanges} from "../src/core/index.ts";

type Request = { readonly id?: number | string; readonly method: string; readonly params?: { readonly name?: string; readonly arguments?: unknown; readonly protocolVersion?: string } };

const calls: { readonly tool: string; readonly input: unknown; readonly ok: boolean; readonly answer: string }[] = [];
let map = sampleMap;
const save = () => writeFileSync(process.env.HEXMAP_RESULT!, JSON.stringify({map, calls}));

function callTool(name: string, input: unknown) {
    const {ok, text, changes} = runAgentTool(map, name, input, {choices: CHOICES});
    // The same way as in an app: check the changes again, then save them.
    const checked = validateChanges(map, changes);
    if (!checked.ok) throw new Error(`The tool made invalid changes: ${checked.problems[0]?.message}`);
    map = applyChanges(map, checked.changes);
    calls.push({tool: name, input, ok, answer: name === "read_map" && ok ? "(the map)" : text});
    save();
    return {content: [{type: "text", text}], isError: !ok};
}

function answer({method, params}: Request): unknown {
    switch (method) {
        case "initialize": return {protocolVersion: params?.protocolVersion, capabilities: {tools: {}}, serverInfo: {name: "hexmap", version: "1.0.0"}};
        case "tools/list": return {tools: agentTools};
        case "tools/call": return callTool(params!.name!, params!.arguments);
        case "ping": return {};
        default: return undefined;
    }
}

save();
createInterface({input: process.stdin}).on("line", (line) => {
    if (!line.trim()) return;
    const request = JSON.parse(line) as Request;
    // Notifications have no ID and get no answer.
    if (request.id === undefined) return;
    const result = answer(request);
    console.log(JSON.stringify({jsonrpc: "2.0", id: request.id, ...(result === undefined ? {error: {code: -32601, message: "Unknown method"}} : {result})}));
});
