import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTextBinningByLength, textBinningPoints } from "./text.js";

const record = (value, seconds, kind = "interaction") => ({
    value,
    kind,
    timestamp: new Date(seconds * 1000).toISOString(),
});

test("text binning groups exact lengths and alphabetizes distinct queries within a group", () => {
    const points = textBinningPoints([
        record("initial", 0, "baseline"),
        record("pear", 1),
        record("plum", 2),
        record("pear", 3),
        record("apple", 4),
        record("apple", 5, "sample"),
    ]);

    assert.deepEqual(groupTextBinningByLength(points), [
        { length: 4, count: 3, values: [["pear", 2], ["plum", 1]] },
        { length: 5, count: 1, values: [["apple", 1]] },
    ]);
});
