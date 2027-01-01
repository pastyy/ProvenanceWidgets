import assert from "node:assert/strict";
import { test } from "node:test";
import { binSliderTemporalHistory } from "./sliderTemporal.js";
import { binThresholds } from "./thresholds.js";

const chartEntries = rows => rows.map(([seconds, value, kind = "interaction"], index) => [index, [{
    kind, value, time: new Date(seconds * 1000),
}]]);
const view = (binning_options = {}) => ({ strategy: "binning", binning_options });
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

test("interaction bins ignore baselines and samples and fill even a short last interval", () => {
    const entries = chartEntries([[0, 99, "baseline"], [1, 10], [2, 99, "sample"], [3, 20], [4, 30], [5, 40], [6, 50]]);
    const bins = binSliderTemporalHistory({ entries, view: view({ bin_width: 2 }), height: 116 });
    assert.deepEqual(bins.map(({ lower, upper, count, low, center, radius }) =>
        [lower, upper, count, low, center, radius]), [
        [0, 2, 2, 15, 28, 20], [2, 4, 2, 35, 68, 20], [4, 5, 1, 50, 98, 10],
    ]);
    assert.equal(bins[0].latest, entries[3][1][0]);
    assert.deepEqual(bins.map(bin => bin.recency), [0.25, 0.75, 1]);
});

test("time bins use real elapsed seconds, retain empty bins and scale diameters by count", () => {
    const entries = chartEntries([[0, 99, "baseline"], [1.5, 10], [2, 20], [3.5, 30], [8, 60], [10, 80], [10, 99, "sample"]]);
    const bins = binSliderTemporalHistory({ entries, mode: "time", view: view({ defined_bin_interval: 4 }), height: 116 });
    assert.deepEqual(bins.map(({ lower, upper, count, center }) => [lower, upper, count, center]),
        [[0, 4, 3, 28], [4, 8, 0, 68], [8, 10, 2, 98]]);
    assert.deepEqual(bins.map(bin => bin.radius), [15, 0, 10]);
    assert.deepEqual(bins.filter(bin => bin.count).map(bin => bin.recency), [0.5, 1]);
    assert.equal(bins[2].low, 70);
    assert.equal(bins[2].latest, entries[5][1][0]);
});

test("range means share membership and keep the original range for restoration", () => {
    const entries = chartEntries([[0, [0, 100], "baseline"], [1, [10, 40]], [2, [20, 70]], [3, [NaN, 90]]]);
    const [bin] = binSliderTemporalHistory({ entries, view: view(), range: true, height: 116 });
    assert.deepEqual([bin.count, bin.low, bin.high, bin.latest.value], [2, 15, 55, [20, 70]]);
});

test("all interval and distribution algorithms reuse the existing cuts", () => {
    const positions = [1, 2, 6, 10, 11, 12, 19.5, 20];
    const entries = chartEntries([[0, 50, "baseline"], ...positions.map(position => [position, 50])]);
    for (const algorithm of ["defined_interval", "equal_interval", "geometric_interval", "quantile", "percentile"]) {
        const options = { algorithm, bin_count: 3, defined_bin_interval: 6 };
        const bins = binSliderTemporalHistory({ entries, mode: "time", view: view(options), height: 116 });
        assert.deepEqual(bins.slice(1).map(bin => bin.lower), binThresholds(options, 0, 20, () => positions));
        assert.equal(bins.reduce((total, bin) => total + bin.count, 0), positions.length);
        for (const bin of bins) assert.ok(2 * bin.radius <= bin.height);
        close(Math.max(...bins.filter(bin => bin.count).map(bin => 2 * bin.radius / bin.height)), 1);
    }
});

test("disabled, invalid and oversized binning use the native view; a zero-duration bin has no bubble", () => {
    const entries = chartEntries([[0, 10], [0, 20]]);
    const config = { entries, mode: "time", height: 116 };
    assert.equal(binSliderTemporalHistory(config), null);
    assert.equal(binSliderTemporalHistory({ ...config, view: { strategy: "composite", default: [view()] } }), null);
    assert.equal(binSliderTemporalHistory({ ...config, view: view({ bin_width: 0 }) }), null);
    assert.equal(binSliderTemporalHistory({ ...config, view: view({ bin_width: 1 }),
        entries: chartEntries([[0, 10], [10001, 20]]) }), null);
    const [bin] = binSliderTemporalHistory({ ...config, view: view() });
    assert.deepEqual([bin.center, bin.count, bin.low, bin.radius], [58, 2, 15, 0]);
    assert.deepEqual(binSliderTemporalHistory({ ...config, view: view(), entries: [] }), []);
});
