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

test("intervals must be positive integers but original selections retain their precision", () => {
    const bins = binRangeHistory([record([0.3, 1]), record([0.5, 0.5])], { ...grid, binWidth: 1 });
    assert.deepEqual(bins.map(b => [b.low, b.high, b.restoreRange]), [[0, 1, [0.3, 1]]]);
    for (const binWidth of [0, null, -1, 0.1, 1.5]) {
        assert.equal(binSliderHistory([], { ...grid, binWidth }), null);
        assert.equal(binRangeHistory([], { ...grid, binWidth }), null);
    }
});

test("all five BinGuru algorithms return distinct integer boundaries and count each value once", () => {
    const data = [0, 1, 2, 25].map(value => record(value));
    const expected = {
        defined_interval: [5, 25], equal_interval: [13, 25], geometric_interval: [5, 25],
        quantile: [2, 25], percentile: [2, 18, 25],
    };
    for (const [algorithm, edges] of Object.entries(expected)) {
        const options = { algorithm, bin_count: 2, defined_bin_interval: 5 };
        const bins = binSliderHistory(data, { ...grid, options });
        assert.deepEqual(bins.map(bin => bin.upper), edges, algorithm);
        assert.equal(bins.reduce((total, bin) => total + bin.count, 0), data.length);
        assert.ok(bins.every(bin => Number.isInteger(bin.lower) && bin.lower < bin.upper));
    }
});

test("equal intervals and quantiles use different boundaries and keep exact edge values", () => {
    const data = [0, 1, 2, 25].map(value => record(value));
    const options = { algorithm: "equal_interval", bin_count: 2 };
    assert.deepEqual(binSliderHistory(data, { ...grid, options }).map(b => [b.upper, b.count]), [[13, 3], [25, 1]]);
    options.algorithm = "quantile";
    assert.deepEqual(binSliderHistory(data, { ...grid, options }).map(b => [b.upper, b.count]), [[2, 2], [25, 2]]);
    const ranges = [record([0, 5]), record([5, 25]), record([9, 25], "sample")];
    assert.deepEqual(binRangeHistory(ranges, { ...grid, options }).map(b => [b.high, b.count]), [[5, 1], [25, 1]]);
    const ties = binSliderHistory([record(5), record(5)], { ...grid, options: { ...options, bin_count: 10 } });
    assert.equal(ties.length, 1);
    assert.equal(ties[0].count, 2);
    assert.ok(ties[0].upper > ties[0].lower);
});
