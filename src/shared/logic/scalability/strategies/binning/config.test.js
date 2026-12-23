import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothConfig } from "../smoothing/config.js";
import {
    resolveSliderBinWidth,
    selectionBinConfig,
    withDefaultScalabilityView,
} from "./config.js";
import { binSelectionRow, selectionBinSnapshot, selectionHistory } from "./selection.js";

test("binning and smoothing activate independently in the configured views", () => {
    const binning = {
        aggregate_view: { strategy: "binning", binning_options: { bin_width: 20 } },
    };
    assert.equal(resolveSliderBinWidth(binning), 20);
    assert.equal(smoothConfig(binning).enabled, false);
    assert.equal(smoothConfig(binning, "temporal_view").enabled, false);

    const smoothing = {
        temporal_view: { strategy: "smoothing" },
        aggregate_view: { strategy: "smoothing", binning_options: { bin_width: 20 } },
    };
    assert.equal(resolveSliderBinWidth(smoothing), null);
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
    assert.equal(resolveSliderBinWidth({ aggregate_view: fallback }), 5);
    assert.equal(resolveSliderBinWidth({ temporal_view: fallback }), null);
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
