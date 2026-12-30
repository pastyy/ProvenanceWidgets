import test from "node:test";
import assert from "node:assert/strict";
import {
    hasStrategy, matchesScalabilityCondition, projectClippedZoomRange,
    projectTemporalSmoothing, resolveScalability, scalabilityMetrics, strategyConfig,
} from "./composite.js";
import { clipConfig } from "./strategies/clipping/config.js";
import { recordTimeView } from "./strategies/clipping/recordTime.js";
import { smoothConfig } from "./strategies/smoothing/config.js";
import { shouldSmooth } from "./strategies/smoothing/trigger.js";
import { timeSmoothView } from "./strategies/smoothing/sliderTime.js";
import { aggWinConfig } from "./strategies/window/config.js";
import { timeZoomConfig } from "./strategies/zoomin/config.js";
import { timeZoomActions, timeZoomRange } from "./strategies/zoomin/autoZoom.js";
import { selectionBinConfig, sliderBinConfig } from "./strategies/binning/config.js";

const records = count => Array.from({ length: count }, (_, index) => ({
    kind: "interaction", value: index % 10, timestamp: new Date(index * 1000).toISOString(),
}));
const composite = (actions, view = "temporal_view") => ({
    [view]: { strategy: "composite", default: actions },
});
const active = (config, name, view = "temporal_view") => hasStrategy(config, view, name);

for (const count of [200, 201, 299, 300]) {
    test(`first matching rule wins at ${count} interactions`, () => {
        const configuration = { temporal_view: { strategy: "composite", rules: [
            { when: { interactions: { lt: 300 } }, apply: [{ strategy: "clipping" }] },
            { when: { interactions: { gt: 200 } }, apply: [{ strategy: "smoothing" }] },
        ] } };
        const resolved = resolveScalability(configuration, records(count));
        assert.equal(active(resolved, "clipping"), count < 300);
        assert.equal(active(resolved, "smoothing"), count >= 300);
    });
}

test("all comparisons and mixed recursive conditions", () => {
    const metrics = scalabilityMetrics(records(4));
    assert.deepEqual(metrics, { interactions: 4, time: 3 });
    for (const operator of ["lt", "lte", "gt", "gte", "eq"]) {
        const expected = { lt: false, lte: true, gt: false, gte: true, eq: true }[operator];
        assert.equal(matchesScalabilityCondition({ interactions: { [operator]: 4 } }, metrics), expected);
    }
    assert.equal(matchesScalabilityCondition({
        interactions: { gte: 4, lt: 5 },
        all: [{ time: { gte: 3 } }, { any: [{ time: { eq: 3 } }, { interactions: { gt: 20 } }] }],
    }, metrics), true);
    assert.equal(matchesScalabilityCondition({ interactions: { gte: 4 }, time: { lt: 3 } }, metrics), false);
});

test("metrics exclude baseline and samples but include their timestamps", () => {
    assert.deepEqual(scalabilityMetrics([
        { kind: "baseline", timestamp: "2026-01-01T00:00:00Z" },
        { kind: "interaction", timestamp: "2026-01-01T00:00:02Z" },
        { kind: "sample", timestamp: "2026-01-01T00:00:10Z" },
        { kind: "interaction", timestamp: "invalid" },
        { kind: "sample", timestamp: null },
    ]), { interactions: 2, time: 10 });
    assert.deepEqual(scalabilityMetrics([]), { interactions: 0, time: 0 });
    assert.equal(scalabilityMetrics([{ kind: "interaction", timestamp: null }]).time, 0);
});

test("empty apply stops evaluation and default is else, not an additive fallback", () => {
    const config = { temporal_view: { strategy: "composite", rules: [
        { when: { interactions: { lt: 10 } }, apply: [] },
        { when: { interactions: { lt: 20 } }, apply: [{ strategy: "clipping" }] },
    ], default: [{ strategy: "zoom_in" }] } };
    for (const name of ["clipping", "zoom_in", "smoothing"]) assert.equal(active(resolveScalability(config, records(5)), name), false);
    assert.equal(active(resolveScalability(config, records(15)), "clipping"), true);
    assert.equal(active(resolveScalability(config, records(20)), "zoom_in"), true);
    assert.equal(active(resolveScalability({ temporal_view: { strategy: "composite" } }), "zoom_in"), false);
});

test("JSON configuration, original history, and independent views", () => {
    const history = records(10);
    const configuration = JSON.parse(JSON.stringify({
        temporal_view: { strategy: "composite", rules: [{ when: { interactions: { gte: 8 } }, apply: [
            { strategy: "clipping", clipping_options: { trigger: { threshold: 3 } } },
        ] }] },
        aggregate_view: { strategy: "composite", default: [{ strategy: "smoothing" }] },
    }));
    const snapshot = JSON.stringify([configuration, history]);
    const resolved = resolveScalability(configuration, history);
    const entries = history.map((record, index) => [index, [{ ...record, time: record.timestamp, sequenceIndex: index + 1 }]]);
    const clipped = recordTimeView({ entries, scalability: resolved });
    assert.equal(clipped.entries.length, 3);
    assert.equal(active(resolved, "clipping"), true);
    assert.equal(active(resolved, "smoothing", "aggregate_view"), true);
    assert.equal(active(resolveScalability(configuration, records(2)), "clipping"), false);
    assert.equal(JSON.stringify([configuration, history]), snapshot);
    assert.equal(resolveScalability(resolved, []), resolved);
});

test("single strategies ignore composite fields and options outside selected actions", () => {
    const config = { temporal_view: { strategy: "zoom_in", rules: null, default: null,
        zoom_in_options: { visibility: "after-trigger", trigger: { threshold: 100 } } } };
    assert.equal(resolveScalability(config, records(5)), config);
    assert.equal(timeZoomConfig(config).visibility, "after-trigger");
    const selected = resolveScalability({ temporal_view: { strategy: "composite",
        zoom_in_options: { visibility: "off" }, default: [{ strategy: "zoom_in" }] } }, []);
    assert.equal(timeZoomConfig(selected).visibility, "all-active");
});

test("invalid structures fail closed per view and warn once per configuration", () => {
    const malformed = [
        { rules: null }, { default: null },
        { rules: [{ when: {}, apply: [] }] },
        { rules: [{ when: { all: [] }, apply: [] }] },
        { rules: [{ when: { any: [] }, apply: [] }] },
        ...[-1, Infinity, NaN, "2"].map(value => ({ rules: [{ when: { interactions: { gte: value } }, apply: [] }] })),
        { rules: [{ when: { elapsedSec: { gt: 1 } }, apply: [] }] },
        { default: [{ strategy: "zoom_in" }, { strategy: "zoom_in" }] },
        { default: [{ strategy: "none" }] }, { default: [{ strategy: "composite" }] },
        { default: [{ strategy: "window" }] },
        { default: [{ strategy: "zoom_in", zoom_in_options: [] }] },
    ];
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = value => warnings.push(value);
    try {
        for (const invalid of malformed) {
            const config = { temporal_view: { strategy: "composite", ...invalid },
                aggregate_view: { strategy: "composite", default: [{ strategy: "clipping" }] } };
            const resolved = resolveScalability(config, records(10));
            for (const name of ["clipping", "zoom_in", "smoothing"]) assert.equal(active(resolved, name), false);
            assert.equal(active(resolved, "clipping", "aggregate_view"), true);
            const before = warnings.length;
            resolveScalability(config, records(20));
            assert.equal(warnings.length, before);
        }
        assert.ok(warnings.length > 0);
    } finally { console.warn = originalWarn; }
});

const clipping = { strategy: "clipping", clipping_options: { trigger: { threshold: 3 } } };
const smoothing = { strategy: "smoothing", smoothing_options: { trigger: { threshold: 4 }, method: { type: "gaussian", options: { sigma: 1 } } } };
const binning = { strategy: "binning", binning_options: { defined_bin_interval: 10 } };

for (const [view, otherView, binConfig] of [
    ["temporal_view", "aggregate_view", selectionBinConfig],
    ["aggregate_view", "temporal_view", sliderBinConfig],
]) {
    test(`${view}: binning/smoothing exclusions validate all branches and warn once`, () => {
        const configuration = {
            [view]: { strategy: "composite", default: [clipping], rules: [
                { when: { interactions: { gt: 100 } }, apply: [smoothing, binning] },
            ] },
            [otherView]: { strategy: "composite", default: [clipping] },
        };
        const warnings = [];
        const original = console.warn;
        try {
            console.warn = warning => warnings.push(warning);
            for (const count of [10, 111]) {
                const resolved = resolveScalability(configuration, records(count));
                assert.equal(active(resolved, "clipping", view), false);
                assert.equal(active(resolved, "binning", view), false);
                assert.equal(active(resolved, "smoothing", view), false);
                assert.equal(active(resolved, "clipping", otherView), true);
            }
            assert.equal(warnings.length, 1);

            configuration[view].default = [binning];
            configuration[view].rules[0].apply = [smoothing];
            assert.ok(binConfig(resolveScalability(configuration, records(10)), "interaction"));
            assert.equal(active(resolveScalability(configuration, records(111)), "smoothing", view), true);

            const badOptions = { ...binning, binning_options: { bin_count: 0 } };
            const resolved = resolveScalability(composite([clipping, badOptions], view), records(10));
            assert.equal(binConfig(resolved, "interaction"), null);
            assert.equal(active(resolved, "clipping", view), true);
            assert.equal(warnings.length, 1);
        } finally { console.warn = original; }
    });
}
test("legacy zoom visibility aliases remain valid with the new options", () => {
    for (const [visibility, expected] of [["always-shown", "all-active"], ["after-threshold", "after-trigger"], ["off", "off"]]) {
        const config = { temporal_view: { strategy: "zoom_in", zoom_in_options: { visibility } } };
        assert.equal(timeZoomConfig(config).visibility, expected);
    }
});

const zoom = { strategy: "zoom_in", zoom_in_options: { visibility: "after-trigger", trigger: { threshold: 2, auto_zoom: true } } };
const windowing = { strategy: "window", window_options: { window_size: 20, window_start: 30 } };
for (const [view, combinations] of [
    ["temporal_view", [[clipping, zoom], [clipping, smoothing], [zoom, smoothing], [clipping, zoom, smoothing],
        [clipping, binning], [binning, zoom], [clipping, binning, zoom]]],
    ["aggregate_view", [[clipping, smoothing], [clipping, windowing], [smoothing, windowing], [clipping, smoothing, windowing],
        [clipping, binning], [binning, windowing], [clipping, binning, windowing]]],
]) {
    for (const combination of combinations) {
        test(`${view} supports ${combination.map(action => action.strategy).join(" + ")}`, () => {
            const resolved = resolveScalability(composite(combination, view), records(10));
            const reverse = resolveScalability(composite([...combination].reverse(), view), records(10));
            for (const action of combination) {
                assert.equal(active(resolved, action.strategy, view), true);
                assert.deepEqual(strategyConfig(resolved, view, action.strategy), strategyConfig(reverse, view, action.strategy));
            }
            assert.equal(clipConfig(resolved, { view }).enabled, combination.includes(clipping));
            assert.equal(smoothConfig(resolved, view).enabled, combination.includes(smoothing));
            if (combination.includes(smoothing)) {
                const { trigger } = smoothConfig(resolved, view);
                assert.equal(shouldSmooth(records(3), trigger), false);
                assert.equal(shouldSmooth(records(4), trigger), true);
            }
            if (view === "aggregate_view") assert.equal(aggWinConfig({ scalability: resolved, min: 0, max: 100 }).enabled, combination.includes(windowing));
        });
    }
}

test("composite smoothing uses the same default thresholds as standalone smoothing", () => {
    for (const view of ["temporal_view", "aggregate_view"]) {
        for (const [type, threshold] of [["interaction", 50], ["time", 3600]]) {
            const action = { strategy: "smoothing", smoothing_options: { trigger: { type } } };
            const resolved = resolveScalability(composite([action], view), records(5));
            assert.deepEqual(smoothConfig(resolved, view).trigger, { type, threshold });
            assert.deepEqual(smoothConfig({ [view]: action }, view).trigger, { type, threshold });
        }
    }
});

test("when overrides zoom gates without replacing its range or explicit off switch", () => {
    const resolved = resolveScalability(composite([zoom]), records(4));
    const config = timeZoomConfig(resolved);
    assert.equal(config.visibility, "all-active");
    assert.equal(config.trigger.threshold, 2);
    const entries = records(4).map((record, index) => [index, [{ time: record.timestamp }]]);
    assert.deepEqual(timeZoomRange(entries, config.trigger), [2, 3]);
    assert.equal(timeZoomActions({ entries, trigger: config.trigger, previousMetric: 4 }).shouldAutoZoom, true);
    assert.equal(timeZoomActions({ entries, trigger: config.trigger, alreadyAutoZoomed: true }).shouldAutoZoom, false);
    assert.equal(timeZoomActions({ entries: entries.slice(0, 1), trigger: config.trigger }).shouldAutoZoom, false);
    assert.equal(timeZoomActions({ entries, trigger: config.trigger, enabled: false }).shouldAutoZoom, false);
    const off = resolveScalability(composite([{ ...zoom, zoom_in_options: { visibility: "off" } }]), records(4));
    assert.equal(timeZoomConfig(off).visibility, "off");
});

test("zoom intersects moving clipped windows and resets when disjoint", () => {
    assert.deepEqual(projectClippedZoomRange([20, 80], [10, 20], [15, 25]), [0, 30]);
    assert.deepEqual(projectClippedZoomRange([20, 80], [10, 20], [30, 40]), [0, 100]);
    assert.deepEqual(projectClippedZoomRange([0, 100], [10, 20], [15, 25]), [0, 100]);
});

test("auto zoom follows new interactions only when explicitly requested", () => {
    const entries = records(5).map((record, index) => [index, [{ time: record.timestamp }]]);
    const options = { entries, trigger: { threshold: 3, auto_zoom: true },
        previousMetric: 4, alreadyAutoZoomed: true };
    assert.equal(timeZoomActions(options).shouldAutoZoom, false);
    assert.equal(timeZoomActions({ ...options, followLatest: true }).shouldAutoZoom, true);
    assert.deepEqual(timeZoomRange(entries, options.trigger), [2, 4]);
    assert.equal(timeZoomActions({ ...options, followLatest: true, enabled: false }).shouldAutoZoom, false);
    assert.equal(timeZoomActions({ ...options, followLatest: true,
        trigger: { ...options.trigger, auto_zoom: false } }).shouldAutoZoom, false);
    assert.equal(timeZoomActions({ ...options, followLatest: true, alreadyAutoZoomed: false }).shouldAutoZoom, false);
});

test("smoothing is computed before zoom; projections retain original fitted values", () => {
    const history = records(10);
    const entries = history.map((record, index) => [index, [{ ...record, time: record.timestamp, sequenceIndex: index + 1 }]]);
    const resolved = resolveScalability(composite([clipping, zoom, smoothing]), history);
    const clipped = recordTimeView({ entries, scalability: resolved });
    const result = timeSmoothView({ scalability: resolved, entries: clipped.entries, records: history, min: 0, max: 100 });
    assert.equal(result.active, true);
    assert.equal(result.samples.length, 3);
    const projected = projectTemporalSmoothing(result.samples, clipped.entries, clipped.entries.slice(1), null, "interaction");
    assert.equal(projected[0].value, result.samples[1].value);
    assert.equal(projected[0].offset, 0);
    assert.equal(projected.at(-1).offset, 1);
});
