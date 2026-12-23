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
    IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", { configurable: true, value: browserWindow.navigator });
for (const key of ["clientWidth", "offsetWidth"]) Object.defineProperty(browserWindow.HTMLElement.prototype, key, { configurable: true, get: () => 400 });
const bounds = () => ({ left: 0, right: 400, top: 0, bottom: 250, width: 400, height: 250 });
browserWindow.HTMLElement.prototype.getBoundingClientRect = bounds;
browserWindow.SVGElement.prototype.getBoundingClientRect = bounds;
browserWindow.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const { createElement, act, StrictMode } = await import("react");
const { createRoot } = await import("react-dom/client");
const compiled = await build({
    stdin: { contents: `
        export { default as Singleslider } from "./src/widgets/SingleSlider.js";
        export { default as Rangeslider } from "./src/widgets/RangeSlider.js";
        export { default as InputText } from "./src/widgets/InputText.js";
        export { default as CheckboxGroup } from "./src/widgets/CheckboxGroup.js";
        export { default as ProvenanceProvider } from "./src/provenance/ProvenanceProvider.js";
        export { default as SuperTemper } from "./src/shared/components/SuperTemper.js";
    `, resolveDir: process.cwd(), loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs",
    loader: { ".js": "jsx" }, jsx: "automatic", external: ["react", "react-dom", "react-dom/client"],
});
const componentModule = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), componentModule, componentModule.exports);
const { Singleslider, Rangeslider, InputText, CheckboxGroup, ProvenanceProvider, SuperTemper } = componentModule.exports;
after(() => browserWindow.close());

const clipping = { strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 6 } } };
const smoothing = { strategy: "smoothing", smoothing_options: { method: { type: "gaussian", options: { sigma: 1 } }, trigger: { threshold: 9999 } } };
const zoom = { strategy: "zoom_in", zoom_in_options: { modes: ["interactions"], visibility: "after-trigger", trigger: { threshold: 3, auto_zoom: false } } };
const windowing = { strategy: "window", window_options: { window_size: 20, window_start: 30 } };
const fixture = (type, mode, count = 12) => ({ schemaVersion: 2, widgetId: "widget", widgetType: type, mode,
    data: Array.from({ length: count + 1 }, (_, index) => ({
        value: type === "input-text" ? `query-${index}` : type === "range-slider" ? [index % 12 * 4, index % 12 * 4 + 20]
            : type === "checkbox-group" ? [index % 2 ? "a" : "b"] : index % 12 * 6,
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
