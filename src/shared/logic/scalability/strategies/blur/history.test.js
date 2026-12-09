import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSelectionTimelineBars } from "../../../selectionTimeline.js";
import { checkboxBlurRecords, checkboxBlurValue } from "./history.js";

const observations = (values, times = values.map((_, i) => i * 1000)) =>
    values.map((value, i) => ({ value, timestamp: new Date(times[i]).toISOString() }));
const isChicken = value => value === "Chicken";

test("checkbox blur fills an occupied interaction bin without filling empty bins", () => {
    const history = observations([
        ["Chicken"], [], ["Chicken", "Beef"], [], [], [], [], ["Chicken"], [],
    ]);
    const records = checkboxBlurRecords(history, isChicken, { width: 3, mode: "interaction" });
    assert.deepEqual(records.map(record => record.blurBin.indices), [[0, 2], [7]]);

    const bars = buildSelectionTimelineBars({ records, maxIndex: history.length + 1 });
    assert.deepEqual(bars.map(({ startValue, endValue }) => [startValue, endValue]), [[0, 3], [6, 9]]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 1.5, "interaction"), ["Chicken"]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 2.5, "interaction"), ["Chicken", "Beef"]);
});

test("time mode bins by elapsed seconds and restores a matching recorded value", () => {
    const history = observations([
        ["Chicken"], [], ["Chicken", "Beef"], ["Chicken", "Lamb"],
    ], [900, 1800, 2900, 8000]);
    const timeDomain = [0, 8000];
    const records = checkboxBlurRecords(history, isChicken, { width: 3, mode: "time", timeDomain });
    assert.deepEqual(records.map(record => record.blurBin.indices), [[0, 2], [3]]);

    const bars = buildSelectionTimelineBars({ records, mode: "time", timeDomain });
    assert.deepEqual(bars.map(({ startValue, endValue }) => [startValue, endValue]), [[0, 3000], [6000, 8000]]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 2000, "time"), ["Chicken"]);
    assert.deepEqual(checkboxBlurValue(history, records[0].blurBin, 3000, "time"), ["Chicken", "Beef"]);
});
