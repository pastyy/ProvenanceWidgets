import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { binMethods } from "./strategies/binning/config.js";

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
const binning = { strategy: "binning", binning_options: { defined_bin_interval: 10 } };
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

async function mount(Widget, initial, providerProps) {
    const container = document.createElement("div"); document.body.append(container);
    const root = createRoot(container);
    let props = initial;
    const render = async extra => {
        props = { ...props, ...extra };
        await act(async () => root.render(createElement(StrictMode, null,
            createElement(ProvenanceProvider, providerProps, createElement(Widget, props)))));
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

async function clearHorizontalZoom() {
    const overlay = document.querySelector('[data-provenance-temporal-brush="widget"] .overlay');
    await act(async () => {
        overlay.dispatchEvent(new browserWindow.MouseEvent("mousedown", { bubbles: true, view: browserWindow, clientX: 20, clientY: 20, buttons: 1 }));
        browserWindow.dispatchEvent(new browserWindow.MouseEvent("mouseup", { bubbles: true, view: browserWindow, clientX: 20, clientY: 20 }));
    });
}

const temporalBinTotal = () => [...document.querySelectorAll('[data-provenance-timeline-bar][data-provenance-bin-count]')]
    .reduce((total, mark) => total + Number(mark.dataset.provenanceBinCount), 0);
const binnedTextValues = container => [...container.querySelectorAll('[data-text-mode="binning"] [data-provenance-bin-count]')]
    .map(mark => mark.dataset.provenanceTemporalValue);

const algorithmBinning = algorithm => ({ strategy: "binning", binning_options: {
    algorithm, bin_count: 3, defined_bin_interval: 5, bin_breaks: [2, 6, 30, 60],
} });

for (const [type, Widget, eventName] of [
    ["checkbox-group", CheckboxGroup, "provenance-timeline-toggle"],
    ["radio-group", RadioGroup, "provenance-timeline-toggle"],
    ["dropdown", SingleSelectDropdown, "provenance-dropdown-toggle"],
    ["multiselect", MultiSelectDropdown, "provenance-dropdown-toggle"],
    ["input-text", InputText, "provenance-dropdown-toggle"],
]) {
    for (const mode of ["interaction", "time"]) {
        test(`${type}/${mode}: every algorithm bins the selection timeline`, async () => {
            const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode, freeze: true,
                provenance: fixture(type, mode), scalability: { temporal_view: binning } });
            try {
                await open(eventName);
                for (const algorithm of Object.keys(binMethods)) {
                    await mounted.render({ scalability: { temporal_view: algorithmBinning(algorithm) } });
                    assert.equal(temporalBinTotal(), 12, algorithm);
                }
            } finally { await mounted.close(); }
        });
        test(`${type}/${mode}: bin overview, binned zoom, clear, and disjoint clipping`, async () => {
            const mounted = await mount(Widget, { id: "widget", options: ["a", "b"], mode, freeze: true,
                provenance: fixture(type, mode), scalability: config([binning, clipping, zoom], "temporal_view") }, { crossFilter: true });
            try {
                await open(eventName);
                assert.equal(temporalBinTotal(), 6);
                await select(document);
                assert.equal(temporalBinTotal(), mode === "time" || type === "input-text" ? 3 : 4);
                if (type === "input-text") {
                    const queries = binnedTextValues(mounted.container).sort();
                    assert.deepEqual(queries, ["query-10", "query-8", "query-9"]);
                }
                await clearHorizontalZoom();
                assert.equal(temporalBinTotal(), 6);
                await select(document);
                await mounted.render({ provenance: fixture(type, mode, 24) });
                assert.equal(temporalBinTotal(), 6);
            } finally { await mounted.close(); }
        });
    }
}

test("selection time bins show per-option cuts and keep a final instant hoverable", async () => {
    const provenance = fixture("checkbox-group", "time");
    const values = [["a"], ["a", "b"], ["a"], ["a"], [], [], [], ["b"], ["b"], ["a", "b"], [], [], ["c"]];
    provenance.data.forEach((record, index) => { record.value = values[index]; });
    const mounted = await mount(CheckboxGroup, { id: "widget", options: ["a", "b", "c"], mode: "time", freeze: true,
        provenance, scalability: { temporal_view: { strategy: "binning", binning_options: { algorithm: "quantile", bin_count: 2 } } } });
    const bars = value => [...mounted.container.querySelectorAll(`[data-provenance-temporal-bin][data-provenance-temporal-value="${value}"]`)];
    try {
        await open("provenance-timeline-toggle");
        assert.equal(bars("a").length, 2);
        assert.equal(bars("b").length, 2);
        assert.match(bars("a")[1].dataset.provenanceTooltipContent, /Time: 30 to 90 s\nCount: 2/);
        assert.match(bars("b")[1].dataset.provenanceTooltipContent, /Time: 80 to 90 s\nCount: 2/);
        assert.equal(bars("a")[1].style.height, bars("b")[1].style.height);
        assert.notEqual(bars("a")[1].style.width, bars("b")[1].style.width);
        const [instant] = bars("c");
        assert.match(instant.dataset.provenanceTooltipContent, /Time: 120 to 120 s\nCount: 1/);
        assert.equal(instant.style.width, "1px");
        assert.equal(instant.style.left, "calc(100% - 1px)");
        assert.equal(instant.hasAttribute("tabindex"), false);
    } finally { await mounted.close(); }
});

test("InputText ignores removed aggregate binning but still applies aggregate clipping", async () => {
    const mounted = await mount(InputText, { id: "widget", freeze: true, provenance: fixture("input-text", "interaction"),
        scalability: { aggregate_view: binning } });
    try {
        const input = mounted.container.querySelector('input');
        await act(async () => {
            input.focus();
            Object.getOwnPropertyDescriptor(browserWindow.HTMLInputElement.prototype, "value").set.call(input, "");
            input.dispatchEvent(new browserWindow.Event("input", { bubbles: true }));
        });
        const suggestions = () => [...mounted.container.querySelectorAll('[role="listbox"] [role="option"]')];
        assert.equal(suggestions().length, 13);
        await mounted.render({ scalability: config([clipping, binning], "aggregate_view") });
        assert.equal(suggestions().length, 6);
    } finally { await mounted.close(); }
});

test("InputText supports an unclipped binned overview with automatic zoom", async () => {
    const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
        trigger: { threshold: 3, auto_zoom: true } } };
    const mounted = await mount(InputText, { id: "widget", freeze: true, provenance: fixture("input-text", "interaction"),
        scalability: config([binning, automatic], "temporal_view") });
    try {
        await open();
        assert.deepEqual(binnedTextValues(mounted.container).sort(), ["query-10", "query-11", "query-12"]);
        await clearHorizontalZoom();
        assert.equal(temporalBinTotal(), 12);
    } finally { await mounted.close(); }
});

const rawTextValues = container => [...container.querySelectorAll('[data-text-mode="bar"] div[data-provenance-temporal-value]')]
    .map(row => row.dataset.provenanceTemporalValue);

test("InputText retains a zoom reduced to one interaction by clipping", async () => {
    const lastOnly = { ...clipping, clipping_options: { trigger: { threshold: 1 } } };
    const mounted = await mount(InputText, { id: "widget", freeze: true, provenance: fixture("input-text", "interaction"),
        scalability: config([binning, clipping, zoom], "temporal_view") });
    try {
        await open();
        const overlay = mounted.container.querySelector('[data-provenance-temporal-brush] .overlay');
        await act(async () => {
            for (const [target, type, x, buttons] of [[overlay, "mousedown", 260, 1], [browserWindow, "mousemove", 400, 1], [browserWindow, "mouseup", 400, 0]]) {
                target.dispatchEvent(new browserWindow.MouseEvent(type, { bubbles: true, view: browserWindow, clientX: x, clientY: 20, buttons }));
            }
        });
        assert.ok(binnedTextValues(mounted.container).includes("query-12"));
        await mounted.render({ scalability: config([binning, lastOnly, zoom], "temporal_view") });
        assert.deepEqual(binnedTextValues(mounted.container), ["query-12"]);
        await mounted.render({ provenance: fixture("input-text", "interaction", 13) });
        assert.equal(temporalBinTotal(), 1);
    } finally { await mounted.close(); }
});

test("InputText auto-zooms to one timestamp in a binned time view", async () => {
    const automatic = { ...zoom, zoom_in_options: { ...zoom.zoom_in_options,
        trigger: { type: "interaction", threshold: 1, auto_zoom: true } } };
    const mounted = await mount(InputText, { id: "widget", mode: "time", freeze: true, provenance: fixture("input-text", "time"),
        scalability: config([binning, automatic], "temporal_view") });
    try {
        await open();
        assert.deepEqual(binnedTextValues(mounted.container), ["query-12"]);
        await clearHorizontalZoom();
        assert.equal(temporalBinTotal(), 12);
    } finally { await mounted.close(); }
});

test("InputText keeps local zoom across binning branches with cross-filtering", async () => {
    const scalability = { temporal_view: { strategy: "composite", rules: [
        { when: { interactions: { eq: 13 } }, apply: [zoom] },
    ], default: [binning, zoom] } };
    const mounted = await mount(InputText, { id: "widget", freeze: true, provenance: fixture("input-text", "interaction"),
        scalability }, { crossFilter: true });
    try {
        await open();
        await select(document);
        const selected = binnedTextValues(mounted.container);
        assert.ok(selected.length > 0 && selected.length < 12);
        await mounted.render({ provenance: fixture("input-text", "interaction", 13) });
        assert.deepEqual(rawTextValues(mounted.container), selected);
        await mounted.render({ provenance: fixture("input-text", "interaction", 14) });
        assert.deepEqual(binnedTextValues(mounted.container), selected);
        assert.equal(temporalBinTotal(), selected.length);
    } finally { await mounted.close(); }
});

for (const [type, Widget, selector] of [
    ["single-slider", Singleslider, "[data-provenance-aggregate-bin]"],
    ["range-slider", Rangeslider, "[data-provenance-aggregate-range][data-provenance-bin-count]"],
]) {
    test(`${type}: scrolling does not change clipped bin boundaries, counts or restore targets`, async () => {
        const history = fixture(type, "interaction");
        const restored = [];
        const mounted = await mount(Widget, { id: "widget", min: 0, max: 100, freeze: true,
            onChange: (value, meta) => { if (meta?.source === "history") restored.push(value); },
            provenance: history, scalability: config([binning, windowing], "aggregate_view") });
        const snapshot = () => [...mounted.container.querySelectorAll(selector)].map(mark => [
            mark.dataset.provenanceAggregateBin ?? mark.dataset.provenanceAggregateRange,
            Number(mark.dataset.provenanceBinCount), mark.getAttribute("aria-label"),
        ]);
        try {
            const full = snapshot();
            assert.ok(full.length > 0);
            const viewport = mounted.container.querySelector('[data-provenance-slider-viewport="windowed"]');
            const scroll = async offset => act(async () => {
                viewport.scrollLeft = offset;
                viewport.dispatchEvent(new browserWindow.Event("scroll"));
            });
            await scroll(880);
            assert.deepEqual(snapshot(), full);
            await mounted.render({ scalability: config([windowing, clipping, binning], "aggregate_view") });
            const recent = snapshot();
            assert.ok(recent.length > 0);
            assert.ok(recent.reduce((total, [, count]) => total + count, 0) < full.reduce((total, [, count]) => total + count, 0));
            assert.ok(recent.every(([bounds]) => full.some(([original]) => bounds === original)));
            await scroll(180);
            assert.deepEqual(snapshot(), recent);
            const mark = mounted.container.querySelector(selector);
            await act(async () => mark.dispatchEvent(new browserWindow.MouseEvent("click", { bubbles: true })));
            assert.equal(restored.length, 1);
            assert.ok(history.data.slice(-6).some(record => JSON.stringify(record.value) === JSON.stringify(restored[0])));

            const quantile = { strategy: "binning", binning_options: { algorithm: "quantile", bin_count: 2 } };
            await mounted.render({ scalability: config([quantile, clipping, windowing], "aggregate_view") });
            const adaptive = snapshot();
            const retained = { ...history, data: [history.data[0], ...history.data.slice(-6)] };
            await mounted.render({ provenance: retained, scalability: config([quantile, windowing], "aggregate_view") });
            assert.deepEqual(snapshot(), adaptive);
            await mounted.render({ provenance: fixture(type, "interaction", 0) });
            assert.deepEqual(snapshot(), []);
        } finally { await mounted.close(); }
    });
}

test("SuperProvenance bins only the clipped and zoomed interactions", async () => {
    const interactions = fixture("single-slider", "interaction").data.slice(1).map((record, index) =>
        ({ widgetId: index % 2 ? "a" : "b", time: new Date(record.timestamp), color: "#123456", index }));
    const mounted = await mount(SuperTemper, { id: "widget", interactions, widgetIds: ["a", "b"],
        scalability: config([clipping, binning, zoom], "temporal_view") });
    const raw = () => mounted.container.querySelectorAll("[data-provenance-super-interaction]");
    const total = () => [...mounted.container.querySelectorAll('[data-provenance-super-track="a"] [data-provenance-super-bin], [data-provenance-super-track="b"] [data-provenance-super-bin]')]
        .reduce((sum, element) => sum + Number(element.dataset.provenanceBinCount), 0);
    try {
        assert.equal(total(), 6);
        assert.equal(raw().length, 0);
        await select(document);
        assert.equal(total(), 4);
        assert.equal(raw().length, 0);
        await clearHorizontalZoom();
        assert.equal(total(), 6);
    } finally { await mounted.close(); }
});

for (const [type, Widget] of [["single-slider", Singleslider], ["range-slider", Rangeslider]]) {
    for (const mode of ["interaction", "time"]) {
        test(`${type}/${mode}: every algorithm bins the aggregate and temporal views`, async () => {
            const mounted = await mount(Widget, { id: "widget", min: 0, max: 100, mode, freeze: true,
                provenance: fixture(type, mode), scalability: { temporal_view: binning, aggregate_view: binning } });
            const selector = type === "single-slider" ? "[data-provenance-aggregate-bin]"
                : "[data-provenance-aggregate-range][data-provenance-bin-count]";
            try {
                await open();
                for (const algorithm of Object.keys(binMethods)) {
                    const view = algorithmBinning(algorithm);
                    await mounted.render({ scalability: { temporal_view: view, aggregate_view: view } });
                    assert.ok(mounted.container.querySelector(selector), algorithm);
                    assert.ok(mounted.container.querySelector("[data-provenance-temporal-bin-point]"), algorithm);
                }
            } finally { await mounted.close(); }
        });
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
    for (const [label, actions] of [
        ["clipping", [clipping]], ["zoom", [zoom]], ["clipping and zoom", [clipping, zoom]],
    ]) test(`InputText/${mode}: temporal smoothing composes with ${label}`, async () => {
        const provenance = fixture("input-text", mode);
        const strategy = threshold => config([...actions, { ...smoothing, smoothing_options: {
            ...smoothing.smoothing_options, trigger: { type: mode, threshold },
        } }], "temporal_view");
        const threshold = mode === "time" ? 100 : 10;
        const mounted = await mount(InputText, { id: "widget", mode, freeze: true, provenance,
            scalability: strategy(threshold + 100) });
        const trajectory = () => mounted.container.querySelector('[data-text-mode="trajectory"] [data-text-trajectory]');
        const marks = () => [...trajectory().querySelectorAll("g path")].map(path => path.getAttribute("d")).join("");
        const rows = () => [...mounted.container.querySelectorAll('[data-text-mode="trajectory"] [data-provenance-temporal-value]')]
            .map(row => row.dataset.provenanceTemporalValue);
        const overview = Array.from({ length: actions.includes(clipping) ? 6 : 12 }, (_, index) => `query-${12 - index}`);
        try {
            await open();
            assert.deepEqual(rows(), overview);
            assert.equal(trajectory().dataset.textTrajectory, "connected");
            const originalDots = marks();
            await mounted.render({ scalability: strategy(threshold) });
            assert.equal(trajectory().dataset.textTrajectory, "gaussian");
            assert.equal(marks(), originalDots);
            assert.doesNotMatch(trajectory().querySelector("path").getAttribute("d"), /NaN|Infinity/);
            if (!actions.includes(zoom)) {
                assert.equal(mounted.container.querySelector("[data-provenance-temporal-brush]"), null);
                return;
            }
            await select(mounted.container);
            const selected = rows();
            assert.ok(selected.length > 1 && selected.length < overview.length);
            assert.ok(selected.every(value => overview.includes(value)));
            assert.equal(marks().match(/M/g).length, selected.length);
            assert.equal(trajectory().dataset.textTrajectory, "gaussian");
            await clearHorizontalZoom();
            assert.deepEqual(rows(), overview);
            assert.equal(marks(), originalDots);
        } finally { await mounted.close(); }
    });
    test(`InputText/${mode}: standalone and composite zoom share the tracks and brush`, async () => {
        const mounted = await mount(InputText, { id: "widget", mode, freeze: true, provenance: fixture("input-text", mode),
            scalability: { temporal_view: zoom } });
        const layout = () => {
            const tracks = mounted.container.querySelector('[data-text-mode="bar"]');
            assert.ok(tracks);
            const brush = mounted.container.querySelector("[data-provenance-temporal-brush]");
            return {
                label: brush.querySelector("svg").getAttribute("aria-label"),
                rows: [...tracks.querySelectorAll("[data-provenance-temporal-value]")].map(row => [
                    row.dataset.provenanceTemporalValue, row.style.order,
                    row.querySelector("[data-provenance-selection-track]").style.background,
                ]),
            };
        };
        try {
            await open();
            const overview = layout();
            const selection = await select(mounted.container);
            const zoomed = layout();
            assert.ok(zoomed.rows.length < overview.rows.length);
            await mounted.render({ scalability: config([zoom], "temporal_view") });
            assert.deepEqual(layout(), overview);
            assert.deepEqual(await select(mounted.container), selection);
            assert.deepEqual(layout(), zoomed);
        } finally { await mounted.close(); }
    });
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

for (const trigger of [{ type: "interaction", threshold: 12 }, { type: "time", threshold: 110 }]) {
    test(`SuperProvenance uses full history for the ${trigger.type} smoothing trigger but draws only retained interactions`, async () => {
        const interactions = fixture("single-slider", "interaction").data.slice(1).map((record, index) => ({
            widgetId: index < 6 ? "older" : "recent", time: new Date(record.timestamp), color: "#123456", index,
        }));
        const smoothingAction = { strategy: "smoothing", smoothing_options: { trigger, blur_radius: 2 } };
        const mounted = await mount(SuperTemper, { id: "widget", interactions: interactions.slice(0, -1),
            widgetIds: ["older", "recent"], scalability: config([clipping, smoothingAction], "temporal_view") });
        const overview = () => mounted.container.querySelectorAll("[data-provenance-super-interaction]");
        const track = id => mounted.container.querySelector(`[data-provenance-super-smoothing="${id}"]`);
        try {
            assert.equal(overview().length, 6);
            assert.equal(track("recent"), null);
            await mounted.render({ interactions });
            assert.equal(overview().length, 6);
            assert.equal(track("recent")?.querySelector("feGaussianBlur").getAttribute("stdDeviation"), "2 0");
            assert.equal(track("recent").querySelectorAll("g rect").length, 6);
            assert.equal(track("older").querySelectorAll("g rect").length, 0);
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

test("SuperProvenance bins the overview and each widget row with every algorithm", async () => {
    const interactions = fixture("single-slider", "interaction").data.slice(1).map((record, index) =>
        ({ widgetId: index % 2 ? "b" : "a", time: new Date(record.timestamp), index }));
    const mounted = await mount(SuperTemper, { id: "widget", interactions, widgetIds: ["a", "b"],
        scalability: { temporal_view: binning } });
    const count = selector => [...mounted.container.querySelectorAll(selector)]
        .reduce((sum, element) => sum + Number(element.dataset.provenanceBinCount), 0);
    try {
        for (const algorithm of Object.keys(binMethods)) {
            await mounted.render({ scalability: { temporal_view: algorithmBinning(algorithm) } });
            assert.equal(count("[data-provenance-super-bin]"), 24, algorithm);
            assert.equal(count('[data-provenance-super-track="a"] [data-provenance-super-bin]'), 6, algorithm);
            assert.equal(count('[data-provenance-super-track="b"] [data-provenance-super-bin]'), 6, algorithm);
        }
    } finally { await mounted.close(); }
});

test("SuperProvenance centers read-only bins and stacks the counts by widget color", async () => {
    const interactions = fixture("single-slider", "interaction", 5).data.slice(1).map((record, index) =>
        ({ widgetId: index % 2 ? "b" : "a", time: new Date(record.timestamp), color: index % 2 ? "blue" : "red", index }));
    const restored = [];
    const mounted = await mount(SuperTemper, { id: "widget", interactions, widgetIds: ["a", "b"],
        onRestore: interaction => restored.push(interaction),
        scalability: { temporal_view: { strategy: "binning", binning_options: { bin_width: 2 } } } });
    const click = async button => act(async () => button.click());
    try {
        const root = mounted.container;
        const bins = [...root.querySelectorAll("[data-provenance-super-bin]")];
        const counts = marks => marks.map(mark => Number(mark.dataset.provenanceBinCount));
        const firstTrack = [...root.querySelectorAll('[data-provenance-super-track="a"] [data-provenance-super-bin]')];
        assert.deepEqual(counts(bins.slice(0, 3)), [2, 2, 1]);
        assert.deepEqual(counts(firstTrack), [1, 1, 1]);
        assert.equal(firstTrack[1].style.left, bins[1].style.left);
        assert.equal(firstTrack[1].style.width, bins[1].style.width);
        assert.equal(firstTrack[1].style.height, "50%");
        assert.equal(firstTrack[1].style.backgroundColor, "red");
        assert.equal(bins[0].style.height, "100%");
        assert.equal(bins[0].style.top, "50%");
        assert.equal(bins[0].style.transform, "translateY(-50%)");
        assert.deepEqual([...bins[0].children].map(segment => [segment.style.backgroundColor, segment.style.flexGrow]), [["red", "1"], ["blue", "1"]]);
        assert.match(bins[0].dataset.provenanceTooltipContent, /Interactions: 1 to 2\nCount: 2\na: 1\nb: 1/);
        assert.equal(bins[0].textContent, "");
        assert.equal(bins[0].hasAttribute("tabindex"), false);
        assert.equal(root.querySelector("[data-provenance-super-interaction]"), null);

        await click(bins[0]);
        await click(firstTrack[2]);
        await act(async () => firstTrack[2].dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
        assert.equal(bins[0].hasAttribute("aria-expanded"), false);
        assert.equal(root.querySelector("[data-provenance-super-bin-details]"), null);
        assert.equal(restored.length, 0);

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
