import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothConfig } from "../smoothing/config.js";
import {
    resolveSliderBinWidth,
    withDefaultScalabilityView,
} from "./config.js";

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
