import assert from "node:assert/strict";
import {test} from "node:test";
import {
    allHexes, applyChanges, type Change, createMap, distance, HEX_CORNERS, hexAt, hexCenter, type HexMapData, hexLine,
    invertChanges, isOnMap, LIMITS, neighbors, parseHex, pathOnMap, readMap, riverId, terrainAt, validateChanges,
} from "./index.ts";

const aria = {id: "aria", type: "player", hex: "2,2", label: "Aria", color: "#a83246", journey: []} as const;
const mill = {id: "mill", type: "location", hex: "3,3", label: "Mill", icon: "village"} as const;
const problems = (map: HexMapData, changes: unknown) => {
    const result = validateChanges(map, changes);
    return result.ok ? [] : result.problems;
};

test("finds the hex under every center and just inside every corner, also with negative numbers", () => {
    for (let row = -4; row <= 5; row++) for (let column = -4; column <= 5; column++) {
        const id = `${column},${row}`;
        const center = hexCenter(id);
        assert.equal(hexAt(center), id);
        for (const corner of HEX_CORNERS) assert.equal(hexAt({x: center.x + corner.x * 0.95, y: center.y + corner.y * 0.95}), id);
    }
});

test("lists neighbors in the order of the sides", () => {
    for (const id of ["4,4", "4,5", "-1,-3"]) neighbors(id).forEach((neighbor, side) => {
        const [center, other, a, b] = [hexCenter(id), hexCenter(neighbor), HEX_CORNERS[side]!, HEX_CORNERS[(side + 1) % 6]!];
        assert.ok(Math.abs((other.x - center.x) / 2 - (a.x + b.x) / 2) < 1e-9);
        assert.ok(Math.abs((other.y - center.y) / 2 - (a.y + b.y) / 2) < 1e-9);
        assert.ok(neighbors(neighbor).includes(id));
        assert.equal(distance(id, neighbor), 1);
    });
});

test("draws lines without gaps", () => {
    for (const to of ["12,1", "1,9", "9,9", "7,2", "1,1"]) {
        const line = hexLine("1,1", to);
        assert.equal(line.length, distance("1,1", to) + 1);
        assert.equal(line.at(-1), to);
        line.slice(1).forEach((hex, index) => assert.equal(distance(line[index]!, hex), 1));
    }
});

test("stays on the map along every edge", () => {
    for (const [columns, rows] of [[6, 7], [7, 6]] as const) {
        const map = createMap(columns, rows);
        const edge = allHexes(map).filter((hex) => /^1,|,1$/.test(hex) || hex.startsWith(`${columns},`) || hex.endsWith(`,${rows}`));
        for (const from of edge) for (const to of edge) {
            const path = pathOnMap(map, from, to);
            assert.ok(path.every((hex) => isOnMap(map, hex)), `${from} to ${to}: ${path.join(" ")}`);
            path.slice(1).forEach((hex, index) => assert.equal(distance(path[index]!, hex), 1));
        }
    }
});

test("keeps labels on one line", () => {
    const result = validateChanges(createMap(5, 5), [{type: "marker", marker: {...mill, label: " Old\n\u202emill\t"}}]);
    assert.deepEqual(result.ok && result.changes, [{type: "marker", marker: {...mill, label: "Old mill"}}]);
});

test("accepts only one way to write a hex", () => {
    for (const wrong of ["", "1", "01,1", "1, 1", "1.5,2", "-0,1", "a,b", "__proto__"]) assert.equal(parseHex(wrong), null);
});

test("applies changes without touching the given map", () => {
    const map = createMap(5, 5);
    const next = applyChanges(map, [
        {type: "terrain", hex: "1,1", terrain: "sea"}, {type: "river", from: "3,3", to: "2,3", present: true},
        {type: "marker", marker: aria}, {type: "move", id: "aria", hex: "3,2"}, {type: "move", id: "aria", hex: "4,2"},
    ]);
    assert.deepEqual(map, createMap(5, 5));
    assert.equal(terrainAt(next, "1,1"), "sea");
    assert.deepEqual(next.rivers, ["2,3/3,3"]);
    assert.deepEqual(next.markers, [{...aria, hex: "4,2", journey: ["2,2", "3,2"]}]);
    assert.equal(riverId("2,3", "3,3"), riverId("3,3", "2,3"));
});

test("takes every kind of change back", () => {
    const map = applyChanges(createMap(5, 5), [
        {type: "terrain", hex: "1,1", terrain: "sea"}, {type: "marker", marker: aria}, {type: "marker", marker: mill}, {type: "move", id: "aria", hex: "3,2"},
    ]);
    const changes: Change[] = [
        {type: "terrain", hex: "1,1", terrain: "lake"}, {type: "terrain", hex: "1,1", terrain: null}, {type: "terrain", hex: "2,1", terrain: "forest"},
        {type: "river", from: "1,1", to: "2,1", present: true}, {type: "marker", marker: {...mill, label: "Old mill"}},
        {type: "move", id: "aria", hex: "4,4"}, {type: "remove-step", id: "aria"}, {type: "remove-step", id: "aria"}, {type: "remove-marker", id: "aria"},
    ];
    const back = applyChanges(applyChanges(map, changes), invertChanges(map, changes));
    const sorted = ({markers, ...rest}: HexMapData) => ({...rest, markers: markers.toSorted((a, b) => a.id.localeCompare(b.id))});
    assert.deepEqual(sorted(back), sorted(map));
    assert.deepEqual(invertChanges(map, [{type: "terrain", hex: "1,1", terrain: "sea"}]), []);
});

test("rivers can fork, and lose one part without the others", () => {
    const fork: Change[] = [["2,2", "3,2"], ["3,2", "4,2"], ["3,2", "3,3"]].map(([from, to]) => ({type: "river", from: from!, to: to!, present: true}));
    const map = applyChanges(createMap(5, 5), fork);
    assert.equal(map.rivers.length, 3);
    // In the other direction, and only once.
    assert.equal(applyChanges(map, [{type: "river", from: "3,2", to: "2,2", present: true}]).rivers.length, 3);
    assert.deepEqual(applyChanges(map, [{type: "river", from: "3,2", to: "2,2", present: false}]).rivers, ["3,2/4,2", "3,2/3,3"]);
});

test("undo keeps what someone else drew elsewhere", () => {
    const map = createMap(5, 5);
    const mine: Change[] = [{type: "terrain", hex: "1,1", terrain: "sea"}];
    const both = applyChanges(map, [...mine, {type: "terrain", hex: "5,5", terrain: "forest"}]);
    assert.deepEqual(applyChanges(both, invertChanges(map, mine)).terrain, {"5,5": "forest"});
});

test("refuses invalid changes and says why", () => {
    const map = applyChanges(createMap(5, 5), [{type: "marker", marker: mill}]);
    const wrong = [
        null, {type: "burn"}, {type: "terrain", hex: "6,1", terrain: "sea"}, {type: "terrain", hex: "1,1", terrain: "lava"},
        {type: "terrain", hex: "1,1"}, {type: "terrain", hex: "__proto__", terrain: "sea"}, {type: "river", from: "1,1", to: "3,1", present: true},
        {type: "marker", marker: {...mill, icon: "pub"}}, {type: "marker", marker: {...mill, label: " "}}, {type: "marker", marker: {...aria, color: "red"}},
        {type: "move", id: "mill", hex: "1,1"}, {type: "move", id: "nobody", hex: "1,1"}, {type: "remove-marker", id: "nobody"},
    ];
    assert.deepEqual(problems(map, wrong).map(({index}) => index), wrong.map((_, index) => index));
    assert.match(problems(map, [wrong[2]])[0]!.message, /outside the map/);
    assert.equal(problems(map, "all").length, 1);
    assert.equal(problems(map, Array(LIMITS.changes + 1).fill({type: "terrain", hex: "1,1", terrain: "sea"})).length, 1);
});

test("accepts a marker that is added and moved at once, and drops unknown fields", () => {
    const result = validateChanges(createMap(5, 5), [{type: "marker", marker: {...aria, admin: true}, extra: 1}, {type: "move", id: "aria", hex: "3,2"}]);
    assert.deepEqual(result, {ok: true, changes: [{type: "marker", marker: aria}, {type: "move", id: "aria", hex: "3,2"}]});
});

test("reads a saved map and refuses a broken one", () => {
    const map = applyChanges(createMap(5, 5), [{type: "terrain", hex: "1,1", terrain: "sea"}, {type: "river", from: "2,3", to: "3,3", present: true}, {type: "marker", marker: mill}]);
    assert.deepEqual(readMap(JSON.parse(JSON.stringify(map))), map);
    for (const broken of [null, [], {...map, version: 2}, {...map, columns: 1e9}, {...map, rivers: [5]}, {...map, terrain: {"9,9": "sea"}}, {...map, markers: [{}]}]) assert.equal(readMap(broken), null);
});

test("handles the largest map at once", () => {
    const map = createMap(LIMITS.columns, LIMITS.rows);
    const changes = allHexes(map).map((hex) => ({type: "terrain", hex, terrain: "sea"}));
    const start = performance.now();
    assert.equal(validateChanges(map, changes).ok, true);
    assert.ok(readMap({...map, terrain: Object.fromEntries(changes.map(({hex, terrain}) => [hex, terrain]))}));
    assert.ok(performance.now() - start < 1_000);
});
