import test from "node:test";
import assert from "node:assert/strict";
import { focusTimeExtent, projectFocus } from "../../linkedFocus.js";
import { superTimeBars } from "./zoomin/superProvenance.js";
import {
    resolveSuperAggregateView,
    resolveSuperTemporalSmoothing,
    resolveSuperTemporalView,
} from "./superProvenance.js";

const interactions = [
    { widgetId: "alpha", time: new Date("2026-01-01T00:00:00Z"), index: 0 },
    { widgetId: "beta", time: new Date("2026-01-01T00:00:01Z"), index: 1 },
    { widgetId: "alpha", time: new Date("2026-01-01T00:00:02Z"), index: 2 },
    { widgetId: "beta", time: new Date("2026-01-01T00:00:03Z"), index: 3 },
    { widgetId: "alpha", time: new Date("2026-01-01T00:00:04Z"), index: 4 },
];

const makeSuperProvenance = () => ({
    registeredWidgets: new Map([["alpha", {}], ["beta", {}], ["idle", {}]]),
    detailedData: new Map([
        ["alpha", interactions.filter(item => item.widgetId === "alpha").map(item => ({
            kind: "interaction", time: item.time, index: item.index,
        }))],
        ["beta", interactions.filter(item => item.widgetId === "beta").map(item => ({
            kind: "interaction", time: item.time, index: item.index,
        }))],
        ["idle", []],
    ]),
});

test("aggregate clipping retains only the configured recent interaction count", () => {
    const superProvenance = makeSuperProvenance();
    const view = resolveSuperAggregateView({
        superProvenance,
        scalability: {
            aggregate_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "interaction", threshold: 2 } },
            },
        },
    });

    assert.equal(view.clipping.boundary, 3);
    assert.equal(view.boxes.find(box => box.widgetId === "alpha").interactionCount, 1);
    assert.equal(view.boxes.find(box => box.widgetId === "beta").interactionCount, 1);
    assert.equal(view.boxes.find(box => box.widgetId === "idle").interactionCount, 0);
    assert.match(view.clippingNotice, /hide 3 interactions/);
    assert.equal(superProvenance.detailedData.get("alpha").length, 3);
});

for (const type of ["savgol", "gaussian", "bspline"]) {
    test(`standalone aggregate view preserves ${type} smoothing`, () => {
        const superProvenance = makeSuperProvenance();
        const baseline = resolveSuperAggregateView({ superProvenance });
        const view = resolveSuperAggregateView({
            superProvenance,
            scalability: {
                aggregate_view: {
                    strategy: "smoothing",
                    smoothing_options: {
                        method: { type, options: {} },
                        trigger: { type: "interaction", threshold: 1 },
                    },
                },
            },
        });

        assert.deepEqual(view.boxes.map(box => box.interactionCount), baseline.boxes.map(box => box.interactionCount));
        assert.ok(Math.abs(view.boxes.reduce((sum, box) => sum + box.width, 0) - 400) < 1e-8);
        if (type === "gaussian") assert.notDeepEqual(view.boxes.map(box => box.width), baseline.boxes.map(box => box.width));
        assert.equal(view.boxes.find(box => box.widgetId === "idle").width, 20);
        assert.equal(view.smoothed, true);
    });
}

test("aggregate composite ignores smoothing while retaining clipping", () => {
    const superProvenance = makeSuperProvenance();
    const clipping = {
        strategy: "clipping",
        clipping_options: { trigger: { type: "interaction", threshold: 3 } },
    };
    const baseline = resolveSuperAggregateView({
        superProvenance,
        scalability: { aggregate_view: clipping },
    });
    const view = resolveSuperAggregateView({
        superProvenance,
        scalability: {
            aggregate_view: {
                strategy: "composite",
                default: [clipping, {
                    strategy: "smoothing",
                    smoothing_options: {
                        method: { type: "gaussian", options: { sigma: 1 } },
                        trigger: { type: "interaction", threshold: 1 },
                    },
                }],
            },
        },
    });

    assert.deepEqual(view, baseline);
    assert.equal(view.clipping.boundary, 2);
    assert.equal(view.boxes.find(box => box.widgetId === "alpha").interactionCount, 2);
    assert.equal(view.boxes.find(box => box.widgetId === "beta").interactionCount, 1);
});

test("temporal clipping limits the view without changing its source sequence", () => {
    const source = [...interactions];
    const view = resolveSuperTemporalView({
        interactions: source,
        width: 500,
        scalability: {
            temporal_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "interaction", threshold: 2 } },
            },
        },
    });

    assert.equal(view.interactions.length, 2);
    assert.equal(view.interactions[0].index, 3);
    assert.equal(view.clipping.boundary, 3);
    assert.equal(source.length, 5);
});

test("time-based clipping and untriggered clipping use recorded timestamps", () => {
    const source = [...interactions];
    const view = resolveSuperTemporalView({
        interactions: source,
        width: 500,
        scalability: {
            temporal_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "time", threshold: 2 } },
            },
        },
    });
    const untriggered = resolveSuperTemporalView({
        interactions: source,
        width: 500,
        scalability: {
            temporal_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "interaction", threshold: 10 } },
            },
        },
    });

    assert.equal(view.interactions.length, 2);
    assert.equal(view.clipping.boundary, 2);
    assert.equal(untriggered.interactions.length, source.length);
});

test("linked focus projects onto clipped Super interactions instead of the full history", () => {
    const view = resolveSuperTemporalView({
        interactions,
        scalability: {
            temporal_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "interaction", threshold: 2 } },
            },
        },
    });
    const points = view.interactions.map((record, index) => ({
        record, position: index, end: index + 1,
    }));
    const project = timeRange => projectFocus({
        timeRange, mode: "interaction", domain: [0, view.interactions.length], points,
    });

    assert.deepEqual(project(focusTimeExtent([interactions[3]])), [0, 50]);
    assert.deepEqual(project(focusTimeExtent([interactions[4]])), [50, 100]);
    assert.equal(project(focusTimeExtent([interactions[1]])), null);
});

test("manual Super focus uses the same clipped bars as the rendered selection", () => {
    const view = resolveSuperTemporalView({
        interactions,
        scalability: {
            temporal_view: {
                strategy: "clipping",
                clipping_options: { trigger: { type: "time", threshold: 2 } },
            },
        },
    });
    const selected = superTimeBars(view.interactions, [0, 50]);

    assert.deepEqual(selected.map(bar => bar.interaction.index), [3]);
    assert.deepEqual(focusTimeExtent(selected.map(bar => bar.interaction)), [
        interactions[3].time.getTime(), interactions[3].time.getTime(),
    ]);
    assert.equal(interactions.length, 5);
});

test("temporal smoothing groups independent density marks on a shared interaction axis", () => {
    const source = interactions.map(interaction => ({
        ...interaction,
        color: interaction.widgetId === "alpha" ? "orange" : "blue",
    }));
    const original = structuredClone(source);
    const smoothing = resolveSuperTemporalSmoothing({
        interactions: source,
        widgetIds: ["alpha", "beta", "idle"],
        scalability: {
            temporal_view: {
                strategy: "smoothing",
                smoothing_options: {
                    blur_radius: 2,
                    trigger: { type: "interaction", threshold: 2 },
                },
            },
        },
    });

    assert.equal(smoothing.active, true);
    assert.equal(smoothing.blurRadius, 2);
    assert.deepEqual(smoothing.tracks.get("alpha"), [
        { key: 0, left: 0, width: 20, color: "orange" },
        { key: 2, left: 40, width: 20, color: "orange" },
        { key: 4, left: 80, width: 20, color: "orange" },
    ]);
    assert.deepEqual(smoothing.tracks.get("beta"), [
        { key: 1, left: 20, width: 20, color: "blue" },
        { key: 3, left: 60, width: 20, color: "blue" },
    ]);
    assert.deepEqual(smoothing.tracks.get("idle"), []);
    assert.deepEqual(source, original);
});

test("temporal density smoothing honors triggers, defaults and disabling", () => {
    const resolve = temporal_view => resolveSuperTemporalSmoothing({
        interactions,
        widgetIds: ["alpha", "beta"],
        scalability: { temporal_view },
    });
    const beforeTrigger = resolve({
        strategy: "smoothing",
        smoothing_options: { trigger: { threshold: 6 } },
    });
    assert.equal(beforeTrigger.active, false);
    assert.deepEqual(beforeTrigger.tracks.get("alpha"), []);
    assert.equal(resolve({ strategy: "none" }).active, false);
    assert.equal(resolve({ strategy: "clipping" }).active, false);
    assert.equal(resolve({ strategy: "zoom_in" }).active, false);
    assert.equal(resolve({ strategy: "smoothing" }).blurRadius, 1.2);
    assert.equal(resolve({
        strategy: "smoothing", smoothing_options: { blur_radius: 0 },
    }).blurRadius, 0);
    assert.equal(resolve({
        strategy: "smoothing", smoothing_options: { blur_radius: -3 },
    }).blurRadius, 0);
    assert.equal(resolve({
        strategy: "smoothing", smoothing_options: { blur_radius: NaN },
    }).blurRadius, 1.2);
    const atTimeTrigger = resolve({
        strategy: "smoothing",
        smoothing_options: { trigger: { type: "time", threshold: 4 } },
    });
    assert.equal(atTimeTrigger.active, true);
    assert.equal(resolve({
        strategy: "smoothing",
        smoothing_options: { trigger: { type: "time", threshold: 5 } },
    }).active, false);
});

test("temporal density smoothing needs no curve-fitting method or minimum sample count", () => {
    const smoothing = resolveSuperTemporalSmoothing({
        interactions: [interactions[0]],
        widgetIds: ["alpha", "beta"],
        scalability: {
            temporal_view: {
                strategy: "smoothing",
                smoothing_options: { trigger: { threshold: 1 } },
            },
        },
    });
    assert.equal(smoothing.active, true);
    assert.equal(smoothing.tracks.get("alpha")[0].width, 100);
    assert.deepEqual(smoothing.tracks.get("beta"), []);
    assert.equal(resolveSuperTemporalSmoothing({}).active, false);
});
