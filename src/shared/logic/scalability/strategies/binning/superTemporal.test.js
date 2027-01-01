import assert from "node:assert/strict";
import { test } from "node:test";
import { superTemporalBinConfig } from "./config.js";
import { binSuperTemporalHistory } from "./superTemporal.js";

const interactions = ["alpha", "beta", "alpha", "beta", "alpha", "alpha", "beta"]
    .map((widgetId, index) => Object.freeze({ widgetId, index }));

test("SuperProvenance bins follow the merged interaction axis and count each widget", () => {
    const options = superTemporalBinConfig({ strategy: "binning", binning_options: { defined_bin_interval: 3 } });
    const { bins, peak } = binSuperTemporalHistory(interactions, options);
    assert.deepEqual(bins.map(({ lower, upper, count }) => [lower, upper, count]),
        [[0, 3, 3], [3, 6, 3], [6, 7, 1]]);
    assert.deepEqual(bins.map(({ widgets }) => [...widgets]),
        [[["alpha", 2], ["beta", 1]], [["beta", 1], ["alpha", 2]], [["beta", 1]]]);
    assert.equal(peak, 3);
    assert.equal(bins[2].left + bins[2].width, 100);
    assert.deepEqual(binSuperTemporalHistory(interactions, {}).bins.map(bin => bin.count), [5, 2]);
});

test("linked filtering keeps bin bounds and includes only selected records", () => {
    const options = { algorithm: "quantile", bin_count: 2 };
    const history = binSuperTemporalHistory(interactions, options);
    const selected = binSuperTemporalHistory(interactions, options, new Set([0, 6]));
    assert.deepEqual(selected.bins.map(bin => [bin.lower, bin.upper]), history.bins.map(bin => [bin.lower, bin.upper]));
    assert.deepEqual(selected.bins.map(bin => bin.count), [1, 1]);
    assert.equal(selected.peak, history.peak);
    assert.deepEqual(binSuperTemporalHistory(interactions, options, new Set()).bins, []);
});

test("disabled, invalid and oversized binning use the original view", () => {
    assert.equal(superTemporalBinConfig({ strategy: "none" }), null);
    assert.equal(superTemporalBinConfig({ strategy: "binning", binning_options: { bin_width: 0 } }), null);
    assert.equal(binSuperTemporalHistory(interactions, null), null);
    assert.equal(binSuperTemporalHistory(Array(10001), { bin_width: 1 }), null);
    assert.deepEqual(binSuperTemporalHistory([], {}).bins, []);
});
