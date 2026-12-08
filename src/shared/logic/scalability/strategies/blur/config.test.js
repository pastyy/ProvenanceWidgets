import assert from "node:assert/strict";
import { test } from "node:test";
import { smoothConfig } from "../smoothing/config.js";
import {
    resolveCheckboxTemporalBlur,
    resolveSliderAggregateBlur,
    withDefaultScalabilityView,
} from "./config.js";

test("blur and smoothing activate independently in the configured views", () => {
    const blur = {
        aggregate_view: { strategy: "blur", blur_options: { blur: 20 } },
        temporal_view: { strategy: "blur", blur_options: { threshold: 3 } },
    };
    assert.equal(resolveSliderAggregateBlur(blur), 20);
    assert.equal(resolveCheckboxTemporalBlur(blur), 3);
    assert.equal(smoothConfig(blur).enabled, false);
    assert.equal(smoothConfig(blur, "temporal_view").enabled, false);

    const smoothing = {
        aggregate_view: { strategy: "smoothing", blur_options: { blur: 20 } },
        temporal_view: { strategy: "smoothing", blur_options: { threshold: 3 } },
    };
    assert.equal(resolveSliderAggregateBlur(smoothing), null);
    assert.equal(resolveCheckboxTemporalBlur(smoothing), null);
    assert.equal(smoothConfig(smoothing).enabled, true);
    assert.equal(smoothConfig(smoothing, "temporal_view").enabled, true);
});

test("missing views use PW defaults and explicit strategies keep precedence", () => {
    const scalability = { temporal_view: { strategy: "zoom_in" } };
    const fallback = { strategy: "blur", blur_options: { blur: 5 } };
    assert.deepEqual(withDefaultScalabilityView(scalability, "aggregate_view", fallback), {
        ...scalability,
        aggregate_view: fallback,
    });
    assert.equal(withDefaultScalabilityView(scalability, "temporal_view", fallback), scalability);
    assert.equal(resolveSliderAggregateBlur({ temporal_view: fallback }), null);
    assert.equal(resolveCheckboxTemporalBlur({ aggregate_view: fallback }), null);
});
