import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTextBlurByLength, layoutTextBlurOccurrences, textBlurPoints } from "./text.js";

const record = (value, seconds, kind = "interaction") => ({
    value,
    kind,
    timestamp: new Date(seconds * 1000).toISOString(),
});

test("text blur groups exact lengths and alphabetizes distinct queries within a group", () => {
    const points = textBlurPoints([
        record("initial", 0, "baseline"),
        record("pear", 1),
        record("plum", 2),
        record("pear", 3),
        record("apple", 4),
        record("apple", 5, "sample"),
    ]);

    assert.deepEqual(groupTextBlurByLength(points), [
        { length: 4, count: 3, values: [["pear", 2], ["plum", 1]] },
        { length: 5, count: 1, values: [["apple", 1]] },
    ]);
});

test("text blur retains repeated submissions and measures time from the first submission", () => {
    const points = textBlurPoints([
        record("", 0, "baseline"),
        record("北京", 2),
        record("北京", 3, "sample"),
        record("👩‍💻", 3.5),
        record("北京", 5),
        record("", 6),
    ]);

    assert.deepEqual(points, [
        { value: "北京", length: 2, index: 1, seconds: 0 },
        { value: "👩‍💻", length: 1, index: 2, seconds: 1.5 },
        { value: "北京", length: 2, index: 3, seconds: 3 },
        { value: "", length: 0, index: 4, seconds: 4 },
    ]);
    assert.deepEqual(textBlurPoints([record("initial", 0, "baseline")]), []);
});

test("text timeline counts appearances independently for each exact query", () => {
    const points = textBlurPoints([
        record("pear", 1),
        record("peach", 2),
        record("plum", 3),
        record("apple", 4),
        record("pear", 5),
    ]);
    const plotted = layoutTextBlurOccurrences(points);

    assert.deepEqual(plotted.map(({ value, appearance }) => [value, appearance]), [
        ["pear", 1], ["peach", 1], ["plum", 1], ["apple", 1], ["pear", 2],
    ]);
});

test("text timeline offsets overlapping dots without changing their lengths or appearance numbers", () => {
    const points = textBlurPoints([
        record("pear", 1),
        record("plum", 2),
        record("kiwi", 3),
        record("pear", 4),
    ]);
    const plotted = layoutTextBlurOccurrences(points);

    assert.deepEqual(plotted.map(({ length, appearance, offset }) => [length, appearance, offset]), [
        [4, 1, -0.5], [4, 1, 0], [4, 1, 0.5], [4, 2, 0],
    ]);
});
