"use client";

import {useId, useState} from "react";
import {describeMap, runAgentTool} from "@robertrug/hexmap/agent";
import {type Change, type HexMapData, invertChanges} from "@robertrug/hexmap/core";
import {CHOICES} from "./sample-map";

const EXAMPLE = `[
  {"do": "add", "name": "Broken Tower", "icon": "ruin",
   "at": {"from": "Lakeholm", "go": "south-east", "hexes": 4}},
  {"do": "fill", "terrain": "forest", "replace": true,
   "area": {"around": "Broken Tower", "radius": 1}},
  {"do": "travel", "who": "The Lantern Company",
   "through": ["Lakeholm", "Broken Tower"]}
]`;

/** What an AI agent does, by hand: no AI is involved, and nothing leaves the browser. */
export function AgentPanel({map, onChange, onClose}: { readonly map: HexMapData; readonly onChange: (changes: Change[]) => void; readonly onClose: () => void }) {
    const [commands, setCommands] = useState(EXAMPLE);
    const [answer, setAnswer] = useState<string | null>(null);
    const [back, setBack] = useState<Change[]>([]);
    const id = useId();

    function run() {
        let input: unknown;
        try {
            input = JSON.parse(commands);
        } catch (error) {
            setAnswer(`This is not valid JSON. ${error instanceof Error ? error.message : ""}`);
            return;
        }
        const {text, changes} = runAgentTool(map, "edit_map", {commands: input}, {choices: CHOICES});
        setAnswer(text);
        if (!changes.length) return;
        setBack(invertChanges(map, changes));
        onChange(changes);
    }

    return <aside aria-labelledby={`${id}-title`} className="agent">
        <header>
            <h2 id={`${id}-title`}>Agent commands</h2>
            <button onClick={onClose} type="button">Close</button>
        </header>
        <p>AI agents edit the map with commands like these. Try them yourself, no AI is connected here.</p>
        <label htmlFor={`${id}-commands`}>Commands</label>
        <textarea autoCapitalize="off" autoComplete="off" id={`${id}-commands`} onChange={(event) => setCommands(event.target.value)} rows={11} spellCheck={false} value={commands}/>
        <div className="agent-actions">
            <button className="mode" onClick={run} type="button">Run commands</button>
            <button disabled={!back.length} onClick={() => {
                onChange(back);
                setBack([]);
                setAnswer("The changes are taken back.");
            }} type="button">Take back</button>
        </div>
        <div aria-live="polite">{answer ? <><h3>Answer to the agent</h3><pre>{answer}</pre></> : null}</div>
        <details>
            <summary>What an agent reads</summary>
            {/* Can be scrolled with the keyboard. */}
            <pre tabIndex={0}>{describeMap(map, {choices: CHOICES})}</pre>
        </details>
    </aside>;
}
