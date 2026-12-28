/**
 * Lets a Claude model solve the tasks. **Only run this when the owner says so:** it uses up the limits of their plan.
 *
 *     pnpm eval:agent                      all tasks
 *     pnpm eval:agent --tasks 1,7          only these
 *     pnpm eval:agent --model <model>
 *
 * It runs Claude Code with the login of its subscription, never with an API key, and without any tool except the two of the map.
 */
import {execFileSync, spawn} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {parseArgs} from "node:util";
import {sampleMap} from "../demo/app/sample-map.ts";
import type {HexMapData} from "../src/core/index.ts";
import {agentTasks} from "./agent-tasks.ts";

const AT_ONCE = 4;
const MAX_MS = 180_000;
const SYSTEM = "You help the players of a pen-and-paper campaign with their hex map. Use the tools to do what the player asks, then answer in one or two sentences. The player can't answer questions.";

const {values} = parseArgs({options: {tasks: {type: "string"}, model: {type: "string", default: "claude-sonnet-5-6"}}});
const root = path.join(import.meta.dirname, "..");
const chosen = values.tasks ? values.tasks.split(",").map(Number) : agentTasks.map((_, index) => index + 1);
if (chosen.some((number) => !agentTasks[number - 1])) throw new Error(`Tasks go from 1 to ${agentTasks.length}.`);

// An API key or another service would be billed for each use.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(ANTHROPIC_|CLAUDE)/.test(name)));
const login = JSON.parse(execFileSync("claude", ["auth", "status"], {env, encoding: "utf8"})) as { authMethod?: string; subscriptionType?: string };
if (login.authMethod !== "claude.ai" || !login.subscriptionType) throw new Error("Claude Code is not signed in with a subscription.");

type Calls = readonly { readonly tool: string; readonly input: unknown; readonly ok: boolean; readonly answer: string }[];
type Output = { readonly result?: string; readonly is_error?: boolean; readonly usage?: Readonly<Record<string, unknown>>; readonly modelUsage?: Readonly<Record<string, unknown>> };

function claude(ask: string, folder: string): Promise<Output> {
    const config = {mcpServers: {hexmap: {
        command: path.join(root, "node_modules/.bin/tsx"), args: [path.join(root, "evals/server.ts")], env: {HEXMAP_RESULT: path.join(folder, "result.json")},
    }}};
    writeFileSync(path.join(folder, "mcp.json"), JSON.stringify(config));
    return new Promise((resolve) => {
        const child = spawn("claude", [
            "--print", "--output-format", "json", "--model", values.model, "--system-prompt", SYSTEM, "--no-session-persistence",
            "--setting-sources", "", "--strict-mcp-config", "--mcp-config", path.join(folder, "mcp.json"),
            "--tools", "", "--allowedTools", "mcp__hexmap__read_map,mcp__hexmap__edit_map",
        ], {cwd: folder, env, timeout: MAX_MS, stdio: ["pipe", "pipe", "pipe"]});
        let [out, problems] = ["", ""];
        child.stdout.on("data", (data) => { out += data; });
        child.stderr.on("data", (data) => { problems += data; });
        child.on("close", () => {
            try {
                resolve(JSON.parse(out) as Output);
            } catch {
                resolve({is_error: true, result: (problems || out || "No answer in time").slice(0, 500)});
            }
        });
        child.stdin.end(ask);
    });
}

async function solve(number: number) {
    const {ask, check} = agentTasks[number - 1]!;
    const folder = mkdtempSync(path.join(tmpdir(), "hexmap-eval-"));
    try {
        const start = performance.now();
        const output = await claude(ask, folder);
        const file = path.join(folder, "result.json");
        const {map, calls} = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as { map: HexMapData; calls: Calls } : {map: sampleMap, calls: []};
        // Without reading the map, "nothing changed" would also pass when the model did nothing at all.
        const solved = !output.is_error && calls.length > 0 && check(map, sampleMap);
        const seconds = Math.round((performance.now() - start) / 1000);
        console.log(`${solved ? "solved    " : "not solved"} ${String(number).padStart(2)}. ${ask} (${calls.length} calls, ${calls.filter(({ok}) => !ok).length} refused, ${seconds} s)`);
        return {number, ask, solved, seconds, calls, answer: output.result, error: Boolean(output.is_error), usage: output.modelUsage ?? output.usage};
    } finally {
        rmSync(folder, {recursive: true, force: true});
    }
}

const results: Awaited<ReturnType<typeof solve>>[] = [];
const waiting = [...chosen];
await Promise.all(Array.from({length: AT_ONCE}, async () => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) results.push(await solve(next));
}));
results.sort((a, b) => a.number - b.number);
mkdirSync(path.join(root, "evals/results"), {recursive: true});
const file = path.join(root, `evals/results/${new Date().toISOString().slice(0, 19).replaceAll(":", "")}-${values.model}.json`);
writeFileSync(file, `${JSON.stringify(results, null, 2)}\n`);
console.log(`\n${results.filter(({solved}) => solved).length} of ${results.length} solved. Details: ${path.relative(root, file)}`);
