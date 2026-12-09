import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSelectionTimelineBars } from "../../../selectionTimeline.js";
import { checkboxBlurRecords, checkboxBlurValue } from "./history.js";

const observations = (values, times = values.map((_, i) => i * 1000)) =>
    values.map((value, i) => ({ value, timestamp: new Date(times[i]).toISOString() }));
const isChicken = value => value === "Chicken";

test("checkbox blur keeps selected and deselected observations in the same interaction bin", () => {
    const history = observations([
        ["Chicken"], [], ["Chicken", "Beef"], [], [], [], [], ["Chicken"], [],
    ]);
    const records = checkboxBlurRecords(history, isChicken, { width: 3, mode: "interaction" });
    assert.deepEqual(records.map(record => record.blurBin.indices), [[0, 1, 2], [3, 4, 5], [6, 7, 8]]);
    assert.deepEqual(records.map(record => record.blurBin.selectedCount), [2, 0, 1]);

    const bars = buildSelectionTimelineBars({ records, maxIndex: history.length + 1 });
    assert.deepEqual(bars.map(({ startValue, endValue }) => [startValue, endValue]), [[0, 3], [3, 6], [6, 9]]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 1.5, "interaction"), []);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 2.5, "interaction"), ["Chicken", "Beef"]);
});

test("time bins leave periods without observations empty and restore recorded states", () => {
    const history = observations([
        ["Chicken"], [], ["Chicken", "Beef"], ["Chicken", "Lamb"],
    ], [900, 1800, 2900, 8000]);
    const timeDomain = [0, 8000];
    const records = checkboxBlurRecords(history, isChicken, { width: 3, mode: "time", timeDomain });
    assert.deepEqual(records.map(record => record.blurBin.indices), [[0, 1, 2], [3]]);
    assert.deepEqual(records.map(record => record.blurBin.selectedCount), [2, 1]);

    const bars = buildSelectionTimelineBars({ records, mode: "time", timeDomain });
    assert.deepEqual(bars.map(({ startValue, endValue }) => [startValue, endValue]), [[0, 3000], [6000, 8000]]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 2000, "time"), []);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 3000, "time"), ["Chicken", "Beef"]);
});

test("500 operations at width 7 yield 71 full blocks and one final block", () => {
    const history = observations(Array.from({ length: 500 }, (_, index) =>
        index % 7 < 4 ? ["Chicken"] : []
    ));
    const records = checkboxBlurRecords(history, isChicken, { width: 7, mode: "interaction" });
    assert.equal(records.length, 72);
    for (const { blurBin } of records.slice(0, -1)) {
        assert.equal(blurBin.indices.length, 7);
        assert.equal(blurBin.selectedCount, 4);
    }
    assert.deepEqual(records.at(-1).blurBin, {
        lower: 497, upper: 500, selectedCount: 3, indices: [497, 498, 499],
    });
});
