import assert from "node:assert/strict";
import {test} from "node:test";
import {distinctInitials} from "./initials.ts";

const letters = (...labels: string[]) => {
    const all = distinctInitials(labels);
    return labels.map((label) => all.get(label));
};

test("uses the first letters of two words, or two letters of one", () => {
    assert.deepEqual(letters("The Lantern Company", "Borin", "Ä", "  Selwyn   Oke "), ["TL", "Bo", "Ä", "SO"]);
});

test("tells names with the same initials apart", () => {
    assert.deepEqual(letters("Aria Fenn", "Anna Falk", "Borin"), ["Ar", "An", "Bo"]);
    assert.deepEqual(letters("Marlon", "Marla", "Mara"), ["Mo", "Ma", "M"]);
});

test("does not take the letters of someone else", () => {
    assert.deepEqual(letters("Aria Fenn", "Anna Falk", "Ada Rook"), ["Ai", "An", "AR"]);
});

test("keeps the initials if nothing tells the names apart", () => {
    assert.deepEqual(letters("Bo", "B o"), ["Bo", "Bo"]);
});
