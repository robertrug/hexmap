/**
 * Installs the package in a new Next.js app outside this repository, like a real app does, and builds it.
 *
 *     pnpm test:package          packs the current code
 *     pnpm test:package 0.1.0    takes this version from npm
 */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";

const root = path.join(import.meta.dirname, "../..");
const app = mkdtempSync(path.join(tmpdir(), "hexmap-app-"));
const run = (cwd: string, ...args: string[]) => execFileSync("pnpm", args, {cwd, stdio: ["ignore", "inherit", "inherit"]});
const read = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8")) as Record<string, Record<string, string>>;
const write = (file: string, content: string | object) => writeFileSync(path.join(app, file), typeof content === "string" ? content : JSON.stringify(content, null, 2));

try {
    let version = process.argv[2];
    if (!version) {
        run(root, "pack", "--pack-destination", app);
        version = `file:./${readdirSync(app).find((file) => file.endsWith(".tgz"))}`;
    }
    const {dependencies, devDependencies} = read("demo/package.json");
    write("package.json", {
        name: "app", private: true, type: "module", packageManager: read("package.json").packageManager,
        dependencies: {...dependencies, "@robertrug/hexmap": version}, devDependencies,
    });
    // pnpm can refuse versions that are only a few minutes old. This one is ours.
    write("pnpm-workspace.yaml", "packages: []\nminimumReleaseAgeExclude: ['@robertrug/hexmap']\n");
    // Stricter than most apps: also checks the types that the package brings along.
    write("tsconfig.json", {
        compilerOptions: {
            target: "ES2022", lib: ["ESNext", "DOM", "DOM.Iterable"], module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx",
            strict: true, noEmit: true, skipLibCheck: false, esModuleInterop: true, isolatedModules: true, resolveJsonModule: true, allowJs: true, incremental: true, plugins: [{name: "next"}],
        },
        include: ["next-env.d.ts", "app"],
    });
    mkdirSync(path.join(app, "app"));
    write("app/layout.tsx", `import type {ReactNode} from "react";
import "@robertrug/hexmap/styles.css";
export default function Layout({children}: {children: ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
`);
    // The page runs on the server and uses the parts for servers there.
    write("app/page.tsx", `import {runAgentTool} from "@robertrug/hexmap/agent";
import {applyChanges, createMap, validateChanges} from "@robertrug/hexmap/core";
import {Map} from "./map";
export default function Page() {
    const empty = createMap(8, 6);
    const {text, changes} = runAgentTool(empty, "edit_map", {commands: [{do: "add", name: "Installed Keep", icon: "castle", at: "3,3"}]});
    const checked = validateChanges(empty, changes);
    if (!checked.ok) throw new Error(text);
    return <Map saved={applyChanges(empty, checked.changes)}/>;
}
`);
    // The texts contain functions, which can't be passed from the server.
    write("app/map.tsx", `"use client";
import {useState} from "react";
import {HexMap} from "@robertrug/hexmap";
import {applyChanges, type HexMapData} from "@robertrug/hexmap/core";
import {texts} from "./texts";
export function Map({saved}: {saved: HexMapData}) {
    const [map, setMap] = useState(saved);
    return <HexMap map={map} mode="edit" onChange={(changes) => setMap((now) => applyChanges(now, changes))} texts={texts}/>;
}
`);
    write("app/texts.ts", readFileSync(path.join(root, "demo/app/texts.ts"), "utf8"));
    run(app, "install", "--no-frozen-lockfile");
    run(app, "exec", "next", "typegen");
    run(app, "exec", "tsc", "--noEmit");
    run(app, "exec", "next", "build");
    const html = readFileSync(path.join(app, ".next/server/app/index.html"), "utf8");
    assert.ok(html.includes("Installed Keep") && html.includes("<svg"), "The page must show the map");
    // The parts for servers must work without React and without a bundler.
    execFileSync("node", ["--input-type=module", "-e", `
        const {createMap} = await import("@robertrug/hexmap/core");
        const {describeMap} = await import("@robertrug/hexmap/agent");
        if (!describeMap(createMap(5, 5)).startsWith("Map: 5 columns")) process.exit(1);
    `], {cwd: app, stdio: "inherit"});
    console.log(`The package works in a new Next.js app: ${version}`);
} finally {
    rmSync(app, {recursive: true, force: true});
}
