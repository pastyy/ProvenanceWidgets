import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTextBlurByLength, layoutTextTemporalAppearances } from "./text.js";

const record = (value, kind = "interaction") => ({ value, kind });

test("text blur groups exact lengths and alphabetizes distinct queries within a group", () => {
    const groups = groupTextBlurByLength([
        record("initial", "baseline"),
        record("pear"),
        record("plum"),
        record("pear"),
        record("apple"),
        record("apple", "sample"),
    ]);

    assert.deepEqual(groups, [
        { length: 4, count: 3, values: [["pear", 2], ["plum", 1]] },
        { length: 5, count: 1, values: [["apple", 1]] },
    ]);
});

test("text blur counts user-perceived characters and filters the original query values", () => {
    const records = [record("北京"), record("👩‍💻"), record("北京"), record("")];

    assert.deepEqual(groupTextBlurByLength(records), [
        { length: 0, count: 1, values: [["", 1]] },
        { length: 1, count: 1, values: [["👩‍💻", 1]] },
        { length: 2, count: 2, values: [["北京", 2]] },
    ]);
    assert.deepEqual(groupTextBlurByLength(records, "北"), [
        { length: 2, count: 2, values: [["北京", 2]] },
    ]);
});

test("text temporal blur counts each exact query separately and skips periodic samples", () => {
    const entries = [
        record("", "baseline"),
        record("pear"),
        record("pear", "sample"),
        record("plum"),
        record("pear"),
    ].map((entry, index) => [index, [entry]]);
    const { max, marks } = layoutTextTemporalAppearances(entries, [0, 10, 10, 20, 30]);

    assert.equal(max, 2);
    assert.deepEqual(marks.map(mark => mark.appearance), [0, 1, 1, 1, 2]);
    assert.deepEqual(marks.map(mark => mark.yOffset), [0, -4, 4, 0, 0]);
});
