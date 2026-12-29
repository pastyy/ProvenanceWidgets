import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothConfig } from "../smoothing/config.js";
import {
    selectionBinConfig,
    sliderBinConfig,
    withDefaultScalabilityView,
} from "./config.js";
import { binSelectionRow, selectionBinSnapshot, selectionHistory } from "./selection.js";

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

test("switching to manual retains automatic cuts as the time axis advances", () => {
    const records = ["A", "B", "A", "A", "A"].map((value, i) => ({
        kind: "interaction", value, timestamp: new Date(i * 1000).toISOString(),
    }));
    const track = options => selectionHistory(records, "time", selectionBinConfig({
        temporal_view: { strategy: "binning", binning_options: options },
    }, "time"));
    const history = track({});
    const auto = binSelectionRow(history, "A", 40);
    const { starts, span, gap } = selectionBinSnapshot(auto, 40 / history.end);
    records.push({ kind: "sample", timestamp: new Date(60000).toISOString() });
    const manual = { auto_binning: false, bin_width: span, gap_px: gap, bin_starts: starts };
    const sizes = options => binSelectionRow(track(options), "A", 40).map(bin => bin.length);
    assert.deepEqual(sizes(manual), [1, 3]);
    assert.deepEqual(sizes({ auto_binning: false, bin_width: 60, gap_px: 10 }), [4]);
});

test("both views reject invalid bin settings without falling back to another algorithm", () => {
    const rejected = binning_options => {
        const view = { strategy: "binning", binning_options };
        assert.equal(sliderBinConfig({ aggregate_view: view }), null);
        assert.equal(selectionBinConfig({ temporal_view: view }, "time"), null);
    };
    for (const n of [-1, 0, 0.5, 1.5, NaN, Infinity, "1", null, Number.MAX_SAFE_INTEGER + 1]) {
        for (const field of ["bin_width", "defined_bin_interval", "bin_count", "gap_px"]) rejected({ [field]: n });
        rejected({ bin_starts: [1, n] });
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

test("time bins use event starts, preserving clears and excluding samples", () => {
    const records = [0, 1, 2, 9, 10].map((time, i) => ({
        value: "A", timestamp: new Date(time * 1000).toISOString(), kind: i === 4 ? "sample" : "interaction",
    }));
    const sizes = algorithm => {
        const history = selectionHistory(records, "time", { algorithm, bin_count: 2 });
        return binSelectionRow(history, "A", 100).map(group => group.length);
    };
    assert.deepEqual(sizes("equal_interval"), [3, 1]);
    assert.deepEqual(sizes("quantile"), [2, 2]);
    records[1].value = null;
    assert.deepEqual(sizes("equal_interval"), [1, 1, 1]);
});
