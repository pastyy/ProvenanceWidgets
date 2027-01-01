import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothConfig } from "../smoothing/config.js";
import {
    binMethods,
    selectionBinConfig,
    sliderBinConfig,
    withDefaultScalabilityView,
} from "./config.js";
import { selectionHistory } from "./selection.js";

test("binning and smoothing activate independently in the configured views", () => {
    const binning = {
        aggregate_view: { strategy: "binning", binning_options: { bin_width: 20 } },
    };
    assert.equal(sliderBinConfig(binning).options.bin_width, 20);
    assert.equal(smoothConfig(binning).enabled, false);
    assert.equal(smoothConfig(binning, "temporal_view").enabled, false);

    const smoothing = {
        temporal_view: { strategy: "smoothing" },
        aggregate_view: { strategy: "smoothing", binning_options: { bin_width: 20 } },
    };
    assert.equal(sliderBinConfig(smoothing), null);
    assert.equal(smoothConfig(smoothing).enabled, true);
    assert.equal(smoothConfig(smoothing, "temporal_view").enabled, true);
});

test("missing views use PW defaults and explicit strategies keep precedence", () => {
    const scalability = { temporal_view: { strategy: "zoom_in" } };
    const fallback = { strategy: "binning", binning_options: { bin_width: 5 } };
    assert.deepEqual(withDefaultScalabilityView(scalability, "aggregate_view", fallback), {
        ...scalability,
        aggregate_view: fallback,
    });
    assert.equal(withDefaultScalabilityView(scalability, "temporal_view", fallback), scalability);
    assert.equal(sliderBinConfig({ aggregate_view: fallback }).options.bin_width, 5);
    assert.equal(sliderBinConfig({ temporal_view: fallback }), null);
});

test("default cuts are shared by all rows and preserve empty intervals and clear events do not split a bin", () => {
    const records = [[0, ["A", "B", "B"]], [1, null], [2, "A"], [10, "B"], [12, "B"]].map(([time, value], index) => ({
        kind: index < 4 ? "interaction" : "sample", value, timestamp: new Date(time * 1000).toISOString(),
    }));
    const options = selectionBinConfig({ temporal_view: { strategy: "binning" } });
    const history = selectionHistory(records, "time", options);
    const geometry = (view, value) => [...view.rows.get(value).values()].map(({ lower, upper, count }) => [lower, upper, count]);
    assert.deepEqual(geometry(history, "A"), [[0, 5, 2]]);
    assert.deepEqual(geometry(history, "B"), [[0, 5, 1], [10, 12, 1]]);
    const filtered = selectionHistory(records, "time", options, record => record === records[0]);
    assert.deepEqual(geometry(filtered, "A"), [[0, 5, 1]]);
    assert.deepEqual(geometry(filtered, "B"), [[0, 5, 1], [10, 12, 0]]);
    assert.equal(filtered.peak, history.peak);
    assert.equal(filtered.rows.get("A").get(0).recency, 0);
});

test("both views reject invalid bin settings without falling back to another algorithm", () => {
    const rejected = binning_options => {
        const view = { strategy: "binning", binning_options };
        assert.equal(sliderBinConfig({ aggregate_view: view }), null);
        assert.equal(selectionBinConfig({ temporal_view: view }), null);
    };
    for (const n of [-1, 0, 0.5, 1.5, NaN, Infinity, "1", null, Number.MAX_SAFE_INTEGER + 1]) {
        for (const field of ["bin_width", "defined_bin_interval", "bin_count"]) rejected({ [field]: n });
    }
    rejected({ algorithm: "quantile", bin_count: 101 });
    rejected({ algorithm: "exponential" });
    for (const bin_count of [1, 100]) {
        const view = { strategy: "none", binning_options: { algorithm: "quantile", bin_count } };
        assert.equal(sliderBinConfig({ aggregate_view: view }), null);
        assert.equal(selectionBinConfig({ temporal_view: view }), null);
        view.strategy = "binning";
        assert.equal(sliderBinConfig({ aggregate_view: view }).options.bin_count, bin_count);
        assert.equal(selectionBinConfig({ temporal_view: view }).bin_count, bin_count);
    }
});

test("time bins use event starts, excluding clears and samples", () => {
    const records = [0, 1, 2, 9, 10].map((time, i) => ({
        value: "A", timestamp: new Date(time * 1000).toISOString(), kind: i === 4 ? "sample" : "interaction",
    }));
    const sizes = algorithm => {
        const history = selectionHistory(records, "time", { algorithm, bin_count: 2 });
        return [...history.rows.get("A").values()].map(bin => bin.count);
    };
    assert.deepEqual(sizes("equal_interval"), [3, 1]);
    assert.deepEqual(sizes("quantile"), [2, 2]);
    records[1].value = null;
    assert.deepEqual(sizes("equal_interval"), [2, 1]);
});

for (const mode of ["interaction", "time"]) {
    test(`${mode}: adaptive cuts follow each option's distribution, not its linked selection`, () => {
        const records = [["A", "B"], "A", "A", null, null, null, "B", "B", ["A", "B"]]
            .map((value, index) => ({ kind: "interaction", value, timestamp: new Date(index * 1000).toISOString() }));
        const geometry = (history, value) => [...history.rows.get(value).values()].map(({ lower, upper, count }) => [lower, upper, count]);
        const end = mode === "time" ? 8 : 9;
        const options = { algorithm: "quantile", bin_count: 2 };
        const history = selectionHistory(records, mode, options);
        assert.equal(history.end, end);
        assert.deepEqual(geometry(history, "A"), [[0, 2, 2], [2, end, 2]]);
        assert.deepEqual(geometry(history, "B"), [[0, 7, 2], [7, end, 2]]);

        const filtered = selectionHistory(records, mode, options, record => record === records[6]);
        assert.deepEqual(geometry(filtered, "A"), [[0, 2, 0], [2, end, 0]]);
        assert.deepEqual(geometry(filtered, "B"), [[0, 7, 1], [7, end, 0]]);
        assert.equal(filtered.peak, history.peak);
        assert.equal(filtered.rows.get("B").get(0).recency, 6 / 8);

        for (const [algorithm, cut] of [["defined_interval", 5], ["equal_interval", Math.round(end / 2)], ["manual_interval", 4]]) {
            const fixed = selectionHistory(records, mode, { algorithm, bin_count: 2, bin_breaks: [4] });
            assert.deepEqual(geometry(fixed, "A"), [[0, cut, 3], [cut, end, 1]], algorithm);
            assert.deepEqual(geometry(fixed, "B"), [[0, cut, 1], [cut, end, 3]], algorithm);
        }
    });

    test(`${mode}: every algorithm counts sparse rows`, () => {
        const records = ["A", null, "B", "A", "C"].map((value, index) => ({
            kind: "interaction", value, timestamp: new Date(index * 1000).toISOString(),
        }));
        for (const algorithm of Object.keys(binMethods)) {
            const { rows } = selectionHistory(records, mode, { algorithm, bin_count: 3, bin_breaks: [1, 2] });
            const total = value => [...rows.get(value).values()].reduce((sum, bin) => sum + bin.count, 0);
            assert.deepEqual([total("A"), total("B"), total("C")], [2, 1, 1], algorithm);
        }
        const { rows } = selectionHistory(records, mode, { algorithm: "quantile", bin_count: 2 });
        const [bucket] = rows.get("C").values();
        assert.equal(bucket.lower, 4);
        assert.equal(bucket.upper, mode === "time" ? 4 : 5);
    });
}
