import assert from "node:assert/strict";
import { test } from "node:test";
import { binRangeHistory, binSliderHistory } from "./history.js";

const record = (value, kind = "interaction") => ({
    value, kind, timestamp: "2026-01-01T00:00:00Z",
});
const grid = { min: 0, max: 25, binWidth: 10 };

test("single values at the upper limit stay in the final bin", () => {
    const bins = binSliderHistory([0, 5, 10, 25].map(value => record(value)), grid);
    assert.deepEqual(bins.map(b => [b.lower, b.upper, b.count, b.value]),
        [[0, 10, 2, 5], [10, 20, 1, 10], [20, 25, 1, 25]]);
});

test("ranges count once per overlapping bin and restore the latest real selection", () => {
    const bins = binRangeHistory([
        record([0, 25], "baseline"), record([0, 25], "sample"),
        record([5, 24]), record([10, 20]), record([20, 25]),
    ], grid);
    assert.deepEqual(bins.map(b => [b.low, b.high, b.count, b.restoreRange]), [
        [0, 10, 1, [5, 24]], [10, 20, 2, [10, 20]], [20, 25, 2, [20, 25]],
    ]);
});

test("decimal boundaries, empty ranges and disabled binning", () => {
    const bins = binRangeHistory([record([0.3, 0.4]), record([0.5, 0.5])],
        { min: 0, max: 1, binWidth: 0.1 });
    assert.equal(bins.length, 1);
    assert.equal(bins[0].high, 0.4);
    assert.equal(binRangeHistory([], { ...grid, binWidth: 0 }), null);
    assert.equal(binRangeHistory([], { ...grid, binWidth: null }), null);
    assert.equal(binRangeHistory([], { ...grid, binWidth: 1e-15 }), null);
});
