import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<html><body></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
const browserWindow = dom.window;
for (const key of ["window", "document", "HTMLElement", "Element", "SVGElement", "Event", "EventTarget", "CustomEvent", "Node", "MutationObserver"]) {
    globalThis[key] = key === "window" ? browserWindow : browserWindow[key];
}
Object.assign(globalThis, {
    getComputedStyle: browserWindow.getComputedStyle.bind(browserWindow),
    requestAnimationFrame: browserWindow.requestAnimationFrame.bind(browserWindow),
    cancelAnimationFrame: browserWindow.cancelAnimationFrame.bind(browserWindow),
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", { configurable: true, value: browserWindow.navigator });
for (const key of ["clientWidth", "offsetWidth"]) Object.defineProperty(browserWindow.HTMLElement.prototype, key, { configurable: true, get: () => 400 });
const bounds = () => ({ left: 0, right: 400, top: 0, bottom: 250, width: 400, height: 250 });
browserWindow.HTMLElement.prototype.getBoundingClientRect = bounds;
browserWindow.SVGElement.prototype.getBoundingClientRect = bounds;
browserWindow.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const { createElement, act, StrictMode, Fragment } = await import("react");
const { createRoot } = await import("react-dom/client");
const compiled = await build({
    stdin: { contents: `
        export { default as Singleslider } from "./src/widgets/SingleSlider.js";
        export { default as Rangeslider } from "./src/widgets/RangeSlider.js";
        export { default as InputText } from "./src/widgets/InputText.js";
        export { default as CheckboxGroup } from "./src/widgets/CheckboxGroup.js";
        export { default as RadioGroup } from "./src/widgets/RadioGroup.js";
        export { default as SingleSelectDropdown } from "./src/widgets/SingleSelectDropdown.js";
        export { default as MultiSelectDropdown } from "./src/widgets/MultiSelectDropdown.js";
        export { default as ProvenanceProvider } from "./src/provenance/ProvenanceProvider.js";
        export { default as SuperTemper } from "./src/shared/components/SuperTemper.js";
        export { default as SuperProvenanceWidget } from "./src/widgets/SuperProvenanceWidget.js";
    `, resolveDir: process.cwd(), loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs",
    loader: { ".js": "jsx" }, jsx: "automatic", external: ["react", "react-dom", "react-dom/client"],
});
const componentModule = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), componentModule, componentModule.exports);
const { Singleslider, Rangeslider, InputText, CheckboxGroup, RadioGroup, SingleSelectDropdown, MultiSelectDropdown, ProvenanceProvider, SuperTemper, SuperProvenanceWidget } = componentModule.exports;
after(() => browserWindow.close());

const clipping = { strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 6 } } };
const smoothing = { strategy: "smoothing", smoothing_options: { method: { type: "gaussian", options: { sigma: 1 } }, trigger: { threshold: 4 } } };
const zoom = { strategy: "zoom_in", zoom_in_options: { modes: ["interactions"], visibility: "after-trigger", trigger: { threshold: 3, auto_zoom: false } } };
const windowing = { strategy: "window", window_options: { window_size: 20, window_start: 30 } };
const fixture = (type, mode, count = 12) => ({ schemaVersion: 2, widgetId: "widget", widgetType: type, mode,
    data: Array.from({ length: count + 1 }, (_, index) => ({
        value: type === "input-text" ? `query-${index}` : type === "range-slider" ? [index % 12 * 4, index % 12 * 4 + 20]
            : ["checkbox-group", "radio-group", "dropdown", "multiselect"].includes(type)
                ? [index % 2 ? "a" : "b"] : index % 12 * 6,
        kind: index ? "interaction" : "baseline", source: index ? "user" : "initial",
        timestamp: new Date(Date.UTC(2026, 0, 1) + index * 10000).toISOString(),
    })) });
const config = (actions, view) => ({ temporal_view: { strategy: "none" }, aggregate_view: { strategy: "none" },
    [view]: { strategy: "composite", default: actions } });

async function mount(Widget, initial) {
    const container = document.createElement("div"); document.body.append(container);
    const root = createRoot(container);
    let props = initial;
    const render = async extra => {
        props = { ...props, ...extra };
        await act(async () => root.render(createElement(StrictMode, null,
            createElement(ProvenanceProvider, null, createElement(Widget, props)))));
    };
    await render();
    return { container, render, async close() { await act(async () => root.unmount()); container.remove(); } };
}
async function open(eventName = "provenance-dropdown-toggle") {
    await act(async () => browserWindow.dispatchEvent(new browserWindow.CustomEvent(eventName, { detail: { target: "widget", open: true } })));
}
async function select(container) {
    const brush = container.querySelector("[data-provenance-temporal-brush]");
    assert.ok(brush?.querySelector(".overlay"), "zoom tool is present");
    const horizontal = brush.querySelector("svg")?.getAttribute("aria-label")?.includes("horizontally");
    const emit = async (target, type, x, y, buttons = 0) => act(async () => target.dispatchEvent(
        new browserWindow.MouseEvent(type, { bubbles: true, view: browserWindow, clientX: x, clientY: y, buttons })));
    await emit(brush.querySelector(".overlay"), "mousedown", horizontal ? 100 : 50, horizontal ? 20 : 45, 1);
    await emit(browserWindow, "mousemove", horizontal ? 280 : 50, horizontal ? 20 : 160, 1);
    await emit(browserWindow, "mouseup", horizontal ? 280 : 50, horizontal ? 20 : 160);
    const selection = brush.querySelector(".selection");
    assert.ok(selection && selection.style.display !== "none", "selection is active");
    return ["x", "y", "width", "height"].map(key => selection.getAttribute(key));
}

for (const [type, Widget] of [["single-slider", Singleslider], ["range-slider", Rangeslider]]) {
    for (const mode of ["interaction", "time"]) {
        for (const [view, combinations] of [
            ["temporal_view", [[clipping, zoom], [clipping, smoothing], [zoom, smoothing], [clipping, zoom, smoothing]]],
            ["aggregate_view", [[clipping, smoothing], [clipping, windowing], [smoothing, windowing], [clipping, smoothing, windowing]]],
        ]) for (const actions of combinations) {
            test(`${type}/${mode}/${view}: ${actions.map(action => action.strategy).join("+")}`, async () => {
                const provenance = fixture(type, mode);
                const snapshot = JSON.stringify(provenance);
                const mounted = await mount(Widget, { id: "widget", min: 0, max: 100, mode, freeze: true, provenance, scalability: config(actions, view) });
                try {
                    if (view === "temporal_view") {
                        await open();
                        assert.equal(Boolean(mounted.container.querySelector("[data-provenance-temporal-smoothing]")), actions.includes(smoothing));
                        assert.equal(Boolean(mounted.container.querySelector("[data-provenance-temporal-brush] .overlay")), actions.includes(zoom));
                        if (actions.includes(zoom)) await select(mounted.container);
                    } else {
                        const viewport = mounted.container.querySelector("[data-provenance-slider-viewport]");
                        assert.equal(viewport.dataset.provenanceSliderViewport, actions.includes(windowing) ? "windowed" : "full");
                        assert.equal(Boolean(mounted.container.querySelector("[data-provenance-smoothing]")), actions.includes(smoothing));
                    }
                    assert.equal(JSON.stringify(provenance), snapshot);
                } finally { await mounted.close(); }
            });
        }
    }
}

test("equivalent zoom branches preserve selection; disabling then re-enabling resets it", async () => {
    const provenance = fixture("single-slider", "interaction");
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true, provenance, scalability: config([clipping, zoom], "temporal_view") });
    try {
        await open();
        const selection = await select(mounted.container);
        await mounted.render({ scalability: { temporal_view: { strategy: "composite", rules: [
            { when: { interactions: { gt: 10 } }, apply: [clipping, zoom, smoothing] },
        ] } } });
        const mark = mounted.container.querySelector("[data-provenance-temporal-brush] .selection");
        assert.deepEqual(["x", "y", "width", "height"].map(key => mark.getAttribute(key)), selection);
        await mounted.render({ scalability: config([], "temporal_view") });
        assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush] .overlay"), null);
        await mounted.render({ scalability: config([clipping, zoom], "temporal_view") });
        assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush] .selection").style.display, "none");
    } finally { await mounted.close(); }
});

test("a matched composite branch still waits for temporal and aggregate smoothing triggers", async () => {
    const provenance = count => fixture("single-slider", "interaction", count);
    const temporal = { strategy: "composite", rules: [{ when: { interactions: { gte: 2 } }, apply: [smoothing] }] };
    const aggregate = config([smoothing], "aggregate_view").aggregate_view;
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true,
        provenance: provenance(3), scalability: { temporal_view: temporal, aggregate_view: aggregate } });
    const temporalCurve = () => mounted.container.querySelector("[data-provenance-temporal-smoothing]");
    const aggregateCurve = () => mounted.container.querySelector("[data-provenance-smoothing]");
    try {
        assert.equal(aggregateCurve(), null);
        await open();
        assert.equal(temporalCurve(), null);
        await mounted.render({ provenance: provenance(4) });
        assert.ok(temporalCurve());
        assert.ok(aggregateCurve());
    } finally { await mounted.close(); }
});

test("aggregate branch updates preserve user scroll until window exits", async () => {
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true,
        provenance: fixture("single-slider", "interaction"), scalability: config([clipping, windowing], "aggregate_view") });
    try {
        const viewport = mounted.container.querySelector("[data-provenance-slider-viewport]");
        await act(async () => { viewport.scrollLeft = 850; viewport.dispatchEvent(new browserWindow.Event("scroll")); });
        const before = viewport.scrollLeft;
        await mounted.render({ scalability: config([clipping, smoothing, windowing], "aggregate_view") });
        assert.equal(viewport.scrollLeft, before);
        await mounted.render({ scalability: config([], "aggregate_view") });
        assert.equal(viewport.scrollLeft, 0);
        await mounted.render({ scalability: config([windowing], "aggregate_view") });
        assert.equal(Number(viewport.dataset.windowStart), 30);
    } finally { await mounted.close(); }
});

for (const mode of ["interaction", "time"]) {
    test(`InputText/${mode}: clipping and zoom coexist`, async () => {
        const mounted = await mount(InputText, { id: "widget", mode, freeze: true, provenance: fixture("input-text", mode), scalability: config([clipping, zoom], "temporal_view") });
        try { await open(); await select(mounted.container); } finally { await mounted.close(); }
    });
    test(`CheckboxGroup/${mode}: all temporal strategies coexist`, async () => {
        const mounted = await mount(CheckboxGroup, { id: "widget", options: ["a", "b"], mode, freeze: true, provenance: fixture("checkbox-group", mode), scalability: config([clipping, zoom, smoothing], "temporal_view") });
        try {
            await open("provenance-timeline-toggle");
            assert.ok(mounted.container.querySelector("[data-provenance-selection-smoothing]"));
            await select(mounted.container);
        } finally { await mounted.close(); }
    });
}

test("SuperProvenance clips and smooths the same zoomable history", async () => {
    const interactions = fixture("single-slider", "interaction").data.slice(1).map((record, index) => ({ widgetId: index % 2 ? "a" : "b", time: new Date(record.timestamp), color: "#123456", index }));
    const mounted = await mount(SuperTemper, { id: "widget", interactions, widgetIds: ["a", "b"], scalability: config([clipping, zoom, smoothing], "temporal_view") });
    try {
        assert.equal(mounted.container.querySelectorAll("[data-provenance-super-interaction]").length, 6);
        assert.ok(mounted.container.querySelector("[data-provenance-super-smoothing]"));
        await select(mounted.container);
    } finally { await mounted.close(); }
});

test("SuperProvenance bins the overview and widget rows and restores the chosen original interaction", async () => {
    const interactions = fixture("single-slider", "interaction", 5).data.slice(1).map((record, index) =>
        ({ widgetId: index % 2 ? "b" : "a", time: new Date(record.timestamp), color: "#123456", index }));
    const restored = [];
    const mounted = await mount(SuperTemper, { id: "widget", interactions, widgetIds: ["a", "b"],
        onRestore: interaction => restored.push(interaction),
        scalability: { temporal_view: { strategy: "binning", binning_options: { bin_width: 2 } } } });
    const click = async button => act(async () => button.click());
    try {
        const root = mounted.container;
        const bins = [...root.querySelectorAll("[data-provenance-super-bin]")];
        const counts = marks => marks.map(mark => Number(mark.dataset.provenanceBinCount));
        const firstTrack = [...root.querySelectorAll('[data-provenance-super-track="a"] button')];
        assert.deepEqual(counts(bins.slice(0, 3)), [2, 2, 1]);
        assert.deepEqual(counts(firstTrack), [1, 1, 1]);
        assert.equal(firstTrack[1].style.left, bins[1].style.left);
        assert.equal(firstTrack[1].style.width, bins[1].style.width);
        assert.equal(root.querySelector("[data-provenance-super-interaction]"), null);

        await click(bins[0]);
        assert.equal(bins[0].getAttribute("aria-expanded"), "true");
        const detail = root.querySelector("[data-provenance-super-bin-details]");
        assert.equal(detail.querySelectorAll("li button").length, 2);
        await click(detail.querySelectorAll("li button")[1]);
        await click(firstTrack[2]);
        assert.equal(restored.length, 2);
        assert.equal(restored[0], interactions[1]);
        assert.equal(restored[1], interactions[4]);

        await mounted.render({ scalability: { temporal_view: { strategy: "none" } } });
        assert.equal(root.querySelector("[data-provenance-super-binning]"), null);
        assert.equal(root.querySelectorAll("[data-provenance-super-interaction]").length, interactions.length);
    } finally { await mounted.close(); }
});

test("SuperProvenance shows only the active view's clipping count on the footprint badge", async () => {
    const widgets = ["widget"];
    const Fixture = ({ scalability, value }) => createElement(Fragment, null,
        createElement(Singleslider, { id: "widget", min: 0, max: 100, value }),
        createElement(SuperProvenanceWidget, { id: "super", default: true, components: widgets, scalability }));
    const mounted = await mount(Fixture, { value: 0, scalability: { aggregate_view: clipping } });
    try {
        const toggle = mounted.container.querySelector('[aria-label="Toggle SuperProvenance temporal view"]');
        const badge = () => mounted.container.querySelector('[data-provenance-clipping-notice="super"]');
        const tooltip = () => document.getElementById(badge()?.dataset.tooltipId);
        const dispatch = async (target, type) => act(async () => {
            target.dispatchEvent(new browserWindow.MouseEvent(type, { bubbles: true, view: browserWindow }));
        });
        const waitForTooltip = async predicate => {
            for (let attempt = 0; attempt < 20 && !predicate(); attempt++) {
                await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
            }
            assert.ok(predicate());
        };

        assert.equal(badge(), null);
        for (let value = 1; value <= 12; value++) await mounted.render({ value });
        assert.equal(badge()?.getAttribute("aria-label"), "6 records hidden");
        assert.equal(badge().parentElement, toggle.parentElement);
        assert.equal(badge().style.right, "-5px");
        assert.equal(badge().style.bottom, "-5px");
        assert.equal(tooltip(), null);
        await dispatch(badge(), "mouseover");
        await waitForTooltip(() => tooltip()?.textContent === "6 records hidden");
        await dispatch(badge(), "click");
        assert.equal(mounted.container.querySelector("[data-provenance-super-temporal]"), null);
        await dispatch(badge(), "mouseout");
        await waitForTooltip(() => !tooltip() || tooltip().classList.contains("react-tooltip__closing"));

        await dispatch(toggle, "click");
        assert.equal(badge(), null);
        await mounted.render({ scalability: { temporal_view: { ...clipping,
            clipping_options: { trigger: { type: "interaction", threshold: 11 } } } } });
        assert.equal(badge()?.getAttribute("aria-label"), "1 record hidden");
        assert.equal(mounted.container.querySelectorAll("[data-provenance-super-interaction]").length, 11);
        assert.doesNotMatch(mounted.container.textContent, /hide \d+ interactions?|records? hidden/);
        await dispatch(toggle, "click");
        assert.equal(badge(), null);
    } finally { await mounted.close(); }
});

test("auto zoom runs on activation, not on every append or equivalent branch update", async () => {
    const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
        trigger: { threshold: 3, auto_zoom: true } } };
    let provenanceChanges = 0;
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true,
        provenance: fixture("single-slider", "interaction"),
        onProvenanceChange: () => provenanceChanges++,
        scalability: config([clipping, automatic], "temporal_view") });
    const selectedValues = () => [...mounted.container.querySelectorAll("[data-provenance-temporal-point]")]
        .map(element => element.getAttribute("data-provenance-value"));
    try {
        await open();
        const initial = selectedValues();
        assert.equal(initial.length, 3);
        const changesBefore = provenanceChanges;
        await mounted.render({ scalability: config([clipping, automatic, smoothing], "temporal_view") });
        await mounted.render({ scalability: config([clipping, automatic], "temporal_view") });
        assert.deepEqual(selectedValues(), initial);
        await mounted.render({ provenance: fixture("single-slider", "interaction", 13) });
        assert.deepEqual(selectedValues(), initial);
        assert.equal(provenanceChanges, changesBefore);
    } finally { await mounted.close(); }
});

test("moving clipping windows intersect selected history and clear disjoint selections", async () => {
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true,
        provenance: fixture("single-slider", "interaction"), scalability: config([clipping, zoom], "temporal_view") });
    try {
        await open();
        await select(mounted.container);
        await mounted.render({ provenance: fixture("single-slider", "interaction", 13) });
        const selection = mounted.container.querySelector("[data-provenance-temporal-brush] .selection");
        assert.notEqual(selection.style.display, "none");
        await mounted.render({ provenance: fixture("single-slider", "interaction", 25) });
        assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush] .selection").style.display, "none");
    } finally { await mounted.close(); }
});

test("auto zoom waits for enough history and respects explicit brush disabling", async () => {
    const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
        trigger: { threshold: 2, auto_zoom: true } } };
    const mounted = await mount(Singleslider, { id: "widget", min: 0, max: 100, freeze: true,
        provenance: fixture("single-slider", "interaction", 0), scalability: config([automatic], "temporal_view") });
    try {
        await open();
        assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush] .overlay"), null);
        await mounted.render({ provenance: fixture("single-slider", "interaction", 6) });
        assert.notEqual(mounted.container.querySelector("[data-provenance-temporal-brush] .selection").style.display, "none");
        await mounted.render({ temporalBrush: false });
        assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush] .overlay"), null);
    } finally { await mounted.close(); }
});

const categoricalWidgets = [
    ["checkbox-group", CheckboxGroup, "provenance-timeline-toggle"],
    ["radio-group", RadioGroup, "provenance-timeline-toggle"],
    ["dropdown", SingleSelectDropdown, "provenance-dropdown-toggle"],
    ["multiselect", MultiSelectDropdown, "provenance-dropdown-toggle"],
];

for (const [widgetType, Widget, eventName] of categoricalWidgets) {
    for (const [type, threshold] of [["interaction", 4], ["time", 40]]) {
        test(`${widgetType}: temporal blur starts at the ${type} threshold`, async () => {
            const provenance = count => fixture(widgetType, type, count);
            const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode: type, freeze: true,
                provenance: provenance(3), scalability: { temporal_view: { strategy: "smoothing",
                    smoothing_options: { blur_radius: 3, trigger: { type, threshold } } } } });
            const blurOverlay = () => document.querySelector('[data-provenance-selection-smoothing="whole-bar"]');
            try {
                await open(eventName);
                assert.ok(document.querySelector("[data-provenance-timeline-bar]"));
                assert.equal(blurOverlay(), null);
                await mounted.render({ provenance: provenance(4) });
                assert.equal(blurOverlay()?.querySelector("feGaussianBlur").getAttribute("stdDeviation"), "3 0");
                assert.ok(document.querySelector("[data-provenance-timeline-bar]"));
            } finally { await mounted.close(); }
        });
    }
}

for (const composite of [false, true]) {
    for (const [type, Widget, eventName] of categoricalWidgets) {
        test(`${type}: auto zoom follows the latest threshold on append (composite=${composite})`, async () => {
            const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
                trigger: { threshold: 3, auto_zoom: true } } };
            const scalability = composite ? config([clipping, automatic], "temporal_view") : { temporal_view: automatic };
            let provenanceChanges = 0;
            const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode: "interaction", freeze: true,
                provenance: fixture(type, "interaction"), scalability,
                onProvenanceChange: () => provenanceChanges++ });
            const assertRange = count => {
                const selection = document.querySelector('[data-provenance-temporal-brush="widget"] .selection');
                assert.ok(selection && selection.style.display !== "none", "auto zoom selection is visible");
                const domainStart = composite ? count - 6 : 0;
                const domainEnd = count + 1;
                const start = domainStart + Number(selection.getAttribute("x")) / 400 * (domainEnd - domainStart);
                const end = start + Number(selection.getAttribute("width")) / 400 * (domainEnd - domainStart);
                assert.ok(Math.abs(start - (count - 2 - (composite ? 1 : 0))) < 1e-9, `range start: ${start}`);
                assert.ok(Math.abs(end - domainEnd) < 1e-9, `range end: ${end}`);
            };
            try {
                await open(eventName);
                assertRange(12);
                const changesBefore = provenanceChanges;
                for (const count of [13, 17]) {
                    await mounted.render({ provenance: fixture(type, "interaction", count) });
                    assertRange(count);
                }
                await mounted.render({ scalability: composite ? config([clipping, automatic, smoothing], "temporal_view")
                    : { temporal_view: { ...automatic } } });
                assertRange(17);
                assert.equal(provenanceChanges, changesBefore);
            } finally { await mounted.close(); }
        });
    }

    test(`InputText: auto zoom selects only the most recent interactions (composite=${composite})`, async () => {
        const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
            trigger: { threshold: 3, auto_zoom: true } } };
        const mounted = await mount(InputText, { id: "widget", mode: "interaction", freeze: true,
            provenance: fixture("input-text", "interaction"),
            scalability: composite ? config([clipping, automatic], "temporal_view") : { temporal_view: automatic } });
        try {
            await open();
            for (const count of [12, 13, 17]) {
                if (count !== 12) await mounted.render({ provenance: fixture("input-text", "interaction", count) });
                const chart = mounted.container.querySelector('[data-provenance-chart-target="widget"]');
                assert.deepEqual(chart.textContent.match(/query-\d+/g), [count - 2, count - 1, count].map(index => `query-${index}`));
            }
        } finally { await mounted.close(); }
    });

    test(`SuperProvenance: auto zoom keeps a trailing threshold-sized selection (composite=${composite})`, async () => {
        const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
            trigger: { threshold: 3, auto_zoom: true } } };
        const interactions = count => fixture("single-slider", "interaction", count).data.slice(1)
            .map((record, index) => ({ widgetId: "a", time: new Date(record.timestamp), color: "#123456", index }));
        const mounted = await mount(SuperTemper, { id: "widget", widgetIds: ["a"], interactions: interactions(12),
            scalability: composite ? config([clipping, automatic], "temporal_view") : { temporal_view: automatic } });
        try {
            for (const count of [12, 13, 17]) {
                if (count !== 12) await mounted.render({ interactions: interactions(count) });
                const indexes = [...mounted.container.querySelectorAll("[data-provenance-super-interaction]")]
                    .map(element => Number(element.getAttribute("data-provenance-super-interaction")));
                const end = composite ? 6 : count;
                assert.deepEqual(indexes, [end - 3, end - 2, end - 1]);
            }
        } finally { await mounted.close(); }
    });
}

for (const [type, Widget, eventName] of [
    ...categoricalWidgets,
    ["input-text", InputText, "provenance-dropdown-toggle"],
]) {
    test(`${type}: appends do not select a range when auto zoom is disabled`, async () => {
        const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode: "interaction", freeze: true,
            provenance: fixture(type, "interaction"), scalability: { temporal_view: zoom } });
        try {
            await open(eventName);
            await mounted.render({ provenance: fixture(type, "interaction", 17) });
            const selection = document.querySelector('[data-provenance-temporal-brush="widget"] .selection');
            assert.equal(selection.style.display, "none");
        } finally { await mounted.close(); }
    });

    test(`${type}: time-mode auto zoom preserves its original time window on append`, async () => {
        const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
            trigger: { threshold: 3, auto_zoom: true } } };
        const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode: "time", freeze: true,
            provenance: fixture(type, "time"), scalability: { temporal_view: automatic } });
        const selectedTimeRange = end => {
            if (type === "input-text") return [...document.querySelectorAll('[data-provenance-zoom-axis="interactions"] text')]
                .map(element => Number(element.textContent.replace(/s$/, "")));
            const selection = document.querySelector('[data-provenance-temporal-brush="widget"] .selection');
            const start = Number(selection.getAttribute("x")) / 400 * end;
            return [start, start + Number(selection.getAttribute("width")) / 400 * end];
        };
        try {
            await open(eventName);
            const initial = selectedTimeRange(120);
            assert.ok(initial.length > 0);
            await mounted.render({ provenance: fixture(type, "time", 17) });
            const updated = selectedTimeRange(170);
            assert.equal(updated.length, initial.length);
            updated.forEach((value, index) => assert.ok(Math.abs(value - initial[index]) < 1e-9));
        } finally { await mounted.close(); }
    });
}
