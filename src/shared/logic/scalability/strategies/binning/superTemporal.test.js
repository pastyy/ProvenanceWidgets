import assert from "node:assert/strict";
import { test } from "node:test";
import { superTemporalBinConfig } from "./config.js";
import { binSuperTemporalHistory } from "./superTemporal.js";

const interactions = ["alpha", "beta", "alpha", "beta", "alpha", "alpha", "beta"]
    .map((widgetId, index) => Object.freeze({ widgetId, index }));

test("SuperProvenance bins follow the merged interaction axis and retain original records", () => {
    const options = superTemporalBinConfig({ strategy: "binning", binning_options: { defined_bin_interval: 3 } });
    const bins = binSuperTemporalHistory(interactions, options);
    assert.deepEqual(bins.map(({ lower, upper, entries }) => [lower, upper, entries.length]),
        [[0, 3, 3], [3, 6, 3], [6, 7, 1]]);
    assert.deepEqual(bins.map(({ widgets }) => [...widgets].map(([id, entries]) => [id, entries.length])),
        [[["alpha", 2], ["beta", 1]], [["beta", 1], ["alpha", 2]], [["beta", 1]]]);
    assert.equal(bins[0].widgets.get("alpha")[1].interaction, interactions[2]);
    assert.equal(bins[2].left + bins[2].width, 100);
    assert.deepEqual(binSuperTemporalHistory(interactions, {}).map(bin => bin.entries.length), [5, 2]);
});

test("linked filtering keeps bin bounds and includes only selected records", () => {
    const options = { algorithm: "quantile", bin_count: 2 };
    const bins = binSuperTemporalHistory(interactions, options);
    const selected = binSuperTemporalHistory(interactions, options, new Set([0, 6]));
    assert.deepEqual(selected.map(bin => [bin.lower, bin.upper]), bins.map(bin => [bin.lower, bin.upper]));
    assert.deepEqual(selected.flatMap(bin => bin.entries.map(entry => entry.sequenceIndex)), [0, 6]);
    assert.deepEqual(binSuperTemporalHistory(interactions, options, new Set()), []);
});

test("disabled, invalid and oversized binning use the original view", () => {
    assert.equal(superTemporalBinConfig({ strategy: "none" }), null);
    assert.equal(superTemporalBinConfig({ strategy: "binning", binning_options: { bin_width: 0 } }), null);
    assert.equal(binSuperTemporalHistory(interactions, null), null);
    assert.equal(binSuperTemporalHistory(Array(10001), { bin_width: 1 }), null);
    assert.deepEqual(binSuperTemporalHistory([], {}), []);
});
