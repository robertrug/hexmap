import assert from "node:assert/strict";
import {test} from "node:test";
import {CHOICES, sampleMap} from "../demo/app/sample-map.ts";
import {runCommands} from "../src/agent/index.ts";
import {agentTasks} from "./agent-tasks.ts";

for (const {ask, check, solution} of agentTasks) test(ask, () => {
    if (!solution.length) return assert.ok(check(sampleMap, sampleMap));
    assert.equal(check(sampleMap, sampleMap), false, "The task must not be done already");
    const result = runCommands(sampleMap, solution, {choices: CHOICES});
    assert.ok(result.ok, result.report);
    assert.ok(check(result.map, sampleMap), result.report);
});
