import test, { after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { interpolateOranges } from "d3";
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
const bounds = () => ({ left: 0, top: 0, right: 400, bottom: 250, width: 400, height: 250 });
browserWindow.HTMLElement.prototype.getBoundingClientRect = bounds;
browserWindow.SVGElement.prototype.getBoundingClientRect = bounds;
browserWindow.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
const { createElement: element, act, StrictMode } = await import("react");
const { createRoot } = await import("react-dom/client");
const compiled = await build({
    stdin: { contents: 'export { default as Singleslider } from "./src/widgets/SingleSlider.js";' +
        'export { default as Rangeslider } from "./src/widgets/RangeSlider.js";' +
        'export { default as InputText } from "./src/widgets/InputText.js";' +
        'export { default as RadioGroup } from "./src/widgets/RadioGroup.js";' +
        'export { default as SingleSelectDropdown } from "./src/widgets/SingleSelectDropdown.js";' +
        'export { default as MultiSelectDropdown } from "./src/widgets/MultiSelectDropdown.js";' +
        'export { default as CheckboxGroup } from "./src/widgets/CheckboxGroup.js";' +
        'export { default as ProvenanceProvider } from "./src/provenance/ProvenanceProvider.js";' +
        'export { default as ProvenanceButton } from "./src/widgets/ProvenanceButton.js";' +
        'export { default as SuperProvenanceWidget } from "./src/widgets/SuperProvenanceWidget.js";' +
        'export { default as SuperTemper } from "./src/shared/components/SuperTemper.js";' +
        'export { default as useWidgetRegistry } from "./src/provenance/hooks/useWidgetRegistry.js";' +
        'export { useCrossFilterEnabled, useCrossFilterSource, useLinkedSelection } from "./src/shared/contexts/CrossFilterContext.js";',
        resolveDir: process.cwd() },
    bundle: true, write: false, platform: "node", format: "cjs", loader: { ".js": "jsx" }, jsx: "automatic",
    external: ["react", "react-dom", "react-dom/client"],
});
const componentModule = { exports: {} };
new Function("require", "module", "exports", compiled.outputFiles[0].text)(createRequire(import.meta.url), componentModule, componentModule.exports);
const { Singleslider, Rangeslider, InputText, CheckboxGroup, RadioGroup, SingleSelectDropdown, MultiSelectDropdown, ProvenanceProvider, SuperTemper, useWidgetRegistry, useCrossFilterSource, useLinkedSelection } = componentModule.exports;
const { ProvenanceButton, SuperProvenanceWidget, useCrossFilterEnabled } = componentModule.exports;
after(() => browserWindow.close());
const origin = Date.UTC(2026, 0, 1);
const stamp = index => new Date(origin + index * 1000).toISOString();
const zoom = { temporal_view: { strategy: "zoom_in", zoom_in_options: { modes: ["interactions"], visibility: "all-active", trigger: { auto_zoom: false } } } };
const fixture = (id, times, widgetType = "single-slider", mode = "interaction") => ({ schemaVersion: 2, widgetId: id, widgetType, mode, sampleIntervalMs: 1000,
    data: [0, ...times].map((time, index) => ({ value: widgetType === "checkbox-group" ? [index % 2 ? "b" : "a"] : widgetType === "input-text" ? "query-" + index : index * 10,
        timestamp: stamp(time), kind: index ? "interaction" : "baseline", source: index ? "user" : "initial" })) });

async function mount(initial = {}) {
    const container = document.createElement("div"); document.body.append(container);
    const root = createRoot(container);
    let configuration = { enabled: true, mode: "interaction", first: fixture("w1", [1, 3, 5]),
        second: fixture("w2", [2, 4, 7]), category: fixture("w3", [6], "checkbox-group"), ...initial };
    let registry;
    let source;
    let linked;
    const changes = [];
    const events = [];
    const listener = event => events.push(event.detail);
    window.addEventListener("provenance-widgets", listener);
    function Probe() {
        registry = useWidgetRegistry();
        source = useCrossFilterSource("manual", "manual", []);
        linked = useLinkedSelection();
        return null;
    }
    const widget = (Widget, id, provenance, extra = {}) => provenance && element(Widget, { key: id, id, provenance, mode: configuration.mode,
        freeze: configuration.freeze ?? true, scalability: configuration.scalability ?? zoom, options: ["a", "b"], onProvenanceChange: (...args) => changes.push(args),
        ...(id === "w3" ? configuration.categoryProps : {}), ...extra });
    const render = async extra => {
        configuration = { ...configuration, ...extra };
        await act(async () => root.render(element(StrictMode, null, element(ProvenanceProvider, { crossFilter: configuration.enabled },
            element(Probe), widget(configuration.firstWidget ?? Singleslider, "w1", configuration.first), widget(Singleslider, "w2", configuration.second),
            widget(configuration.categoryWidget ?? CheckboxGroup, "w3", configuration.category), widget(InputText, "text", configuration.text, configuration.textProps),
            configuration.super && element(SuperTemper, { id: "super", interactions: configuration.super, widgetIds: ["w1", "w2", "w3"], scalability: zoom, onRestore: () => {} }),
            configuration.isolated && element(ProvenanceProvider, { crossFilter: true }, widget(Singleslider, "isolated", configuration.isolated))))));
    };
    const open = async id => act(async () => window.dispatchEvent(new CustomEvent(id === "w3" && ![SingleSelectDropdown, MultiSelectDropdown].includes(configuration.categoryWidget) ? "provenance-timeline-toggle" : "provenance-dropdown-toggle", { detail: { target: id, open: true } })));
    const publish = async input => act(async () => source.publish(input));
    await render();
    for (const id of ["w1", "w2", "w3", "text", "isolated"]) await open(id);
    changes.length = 0;
    return { container, render, open, publish, changes, events, registry: () => registry, linked: () => linked,
        close: async () => { await act(async () => root.unmount()); container.remove(); window.removeEventListener("provenance-widgets", listener); } };
}

const points = (mounted, id) => [...mounted.container.querySelectorAll('[data-provenance-chart-target="' + id + '"] [data-provenance-temporal-point]')];
const values = (mounted, id) => points(mounted, id).map(point => Number(point.dataset.provenanceValue));
const brush = (mounted, id) => mounted.container.querySelector('[data-provenance-temporal-brush="' + id + '"]');
const emit = async (target, name, x, y, buttons = 0) => act(async () => target.dispatchEvent(new browserWindow.MouseEvent(name, { bubbles: true, view: browserWindow, clientX: x, clientY: y, buttons })));
const interactionSelection = (id, first, last) => ({ mode: "interaction", records: [first, last].map(sequenceIndex => ({ widgetId: id, sequenceIndex, kind: "interaction" })) });

const withSample = (provenance, time) => ({ ...provenance, data: [
    ...provenance.data.filter(record => record.kind !== "sample"),
    { ...provenance.data.at(-1), timestamp: stamp(time), kind: "sample", source: "time" },
] });
const near = (actual, expected) => assert.ok(Math.abs(Number(actual) - expected) < 0.001, actual + " != " + expected);

for (const enabled of [true, false]) {
    test("time zoom stays anchored while the trailing sample advances, crossFilter=" + enabled, async () => {
        const first = withSample(fixture("w1", [1, 3, 5], "single-slider", "time"), 8);
        const second = withSample(fixture("w2", [2, 4, 7], "single-slider", "time"), 8);
        const mounted = await mount({ enabled, mode: "time", first, second, category: null });
        try {
            await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 64, 1);
            await emit(window, "mousemove", -10, 232, 1);
            await emit(window, "mouseup", -10, 232);
            if (enabled) assert.deepEqual(mounted.linked().timeRange, [origin + 2000, origin + 8000]);
            for (const time of [9, 12, 16]) {
                await mounted.render({ first: withSample(first, time), second: withSample(second, time) });
                if (enabled) {
                    assert.ok(mounted.linked());
                    assert.deepEqual(mounted.linked().timeRange, [origin + 2000, origin + 8000]);
                    assert.deepEqual(values(mounted, "w1"), [20, 30]);
                    const target = brush(mounted, "w1").querySelector(".selection");
                    near(target.getAttribute("y"), 8 + 2 / time * 224);
                    near(target.getAttribute("height"), 6 / time * 224);
                }
                const selection = brush(mounted, "w2").querySelector(".selection");
                near(selection.getAttribute("y"), 8 + 2 / time * 224);
                near(selection.getAttribute("height"), 6 / time * 224);
                assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 1);
                assert.equal(mounted.changes.length, 0);
            }
        } finally { await mounted.close(); }
    });
}

for (const enabled of [true, false]) {
    test("categorical time zoom keeps absolute endpoints including the old now, crossFilter=" + enabled, async () => {
        const category = withSample(fixture("w3", [1, 3, 5], "checkbox-group", "time"), 8);
        const first = withSample(fixture("w1", [1, 3, 5], "single-slider", "time"), 8);
        const mounted = await mount({ enabled, mode: "time", category, first, second: null });
        try {
            await emit(brush(mounted, "w3").querySelector(".overlay"), "mousedown", 100, 12, 1);
            await emit(window, "mousemove", 400, 12, 1);
            await emit(window, "mouseup", 400, 12);
            for (const time of [9, 12, 16]) {
                await mounted.render({ category: withSample(category, time), first: withSample(first, time) });
                if (enabled) {
                    assert.ok(mounted.linked());
                    assert.deepEqual(mounted.linked().timeRange, [origin + 2000, origin + 8000]);
                    assert.deepEqual(values(mounted, "w1"), [20, 30]);
                }
                const selection = brush(mounted, "w3").querySelector(".selection");
                near(selection.getAttribute("x"), 2 / time * 400);
                near(selection.getAttribute("width"), 6 / time * 400);
                assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 1);
            }
        } finally { await mounted.close(); }
    });
}

test("actual timer samples preserve both the source and linked time selections", async context => {
    context.mock.timers.enable({ apis: ["Date", "setInterval"], now: origin + 8000 });
    const mounted = await mount({ mode: "time", freeze: false,
        first: withSample(fixture("w1", [1, 3, 5], "single-slider", "time"), 8),
        second: withSample(fixture("w2", [2, 4, 7], "single-slider", "time"), 8), category: null });
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 64, 1);
        await emit(window, "mousemove", -10, 204, 1);
        await emit(window, "mouseup", -10, 204);
        for (const time of [9, 10, 11]) {
            await act(async () => context.mock.timers.tick(1000));
            assert.deepEqual(mounted.linked().timeRange, [origin + 2000, origin + 7000]);
            for (const id of ["w1", "w2"]) {
                const selection = brush(mounted, id).querySelector(".selection");
                near(selection.getAttribute("y"), 8 + 2 / time * 224);
                near(selection.getAttribute("height"), 5 / time * 224);
                const records = mounted.registry().registrations.get(id).getProvenance().data;
                assert.equal(records.at(-1).kind, "sample");
                assert.equal(Date.parse(records.at(-1).timestamp), origin + time * 1000);
            }
            assert.deepEqual(values(mounted, "w1"), [20, 30]);
            assert.equal(mounted.changes.length, 0);
        }
    } finally { await mounted.close(); context.mock.timers.reset(); }
});

for (const enabled of [true, false]) {
    test("text time zoom keeps its absolute range as samples advance, crossFilter=" + enabled, async () => {
        const text = withSample(fixture("text", [1, 4, 7], "input-text", "time"), 8);
        const first = withSample(fixture("w1", [1, 3, 5], "single-slider", "time"), 8);
        const mounted = await mount({ enabled, mode: "time", text, first, second: null, category: null });
        try {
            await emit(brush(mounted, "text").querySelector(".overlay"), "mousedown", 100, 12, 1);
            await emit(window, "mousemove", 400, 12, 1);
            await emit(window, "mouseup", 400, 12);
            for (const time of [9, 12]) {
                await mounted.render({ text: withSample(text, time), first: withSample(first, time) });
                if (enabled) assert.deepEqual(mounted.linked().timeRange, [origin + 2000, origin + 8000]);
                const selection = brush(mounted, "text").querySelector(".selection");
                near(selection.getAttribute("x"), 2 / time * 400);
                near(selection.getAttribute("width"), 6 / time * 400);
            }
        } finally { await mounted.close(); }
    });
}

test("plain input history places new terms first and keeps repeated terms in place", async () => {
    const text = fixture("text", [1, 2, 3], "input-text");
    text.data[3].value = text.data[1].value;
    const mounted = await mount({ text, textProps: { scalability: { temporal_view: { strategy: "none" } } } });
    try {
        const rows = mounted.container.querySelectorAll('[data-provenance-chart-target="text"] [data-provenance-temporal-value]');
        assert.deepEqual([...rows].map(row => row.dataset.provenanceTemporalValue), ["query-2", "query-1"]);
        assert.equal(rows[1].querySelectorAll("[data-provenance-selection-track] > span").length, 2);
    } finally { await mounted.close(); }
});

for (const mode of ["time", "interaction"]) {
    test("plain input history shares Checkbox labels and preserves restore in " + mode, async () => {
        const text = fixture("text", [1, 3, 7], "input-text", mode);
        const mounted = await mount({
            mode, text, freeze: false, first: null, second: null,
            category: fixture("w3", [1, 3, 7], "checkbox-group", mode),
            scalability: { temporal_view: { strategy: "none" } },
            textProps: { temporalHistoryRestore: true },
        });
        try {
            const row = mounted.container.querySelector('[data-provenance-temporal-value="query-1"]');
            const checkbox = mounted.container.querySelector("[data-provenance-checkbox-track] label");
            const label = row.firstElementChild;
            const track = row.querySelector("[data-provenance-selection-track]");
            assert.equal(label.style.padding, checkbox.style.padding);
            assert.equal(label.firstElementChild.style.whiteSpace, "nowrap");
            assert.equal(label.firstElementChild.style.color, checkbox.firstElementChild.style.color);
            assert.equal(label.style.textShadow, "");
            assert.equal(label.style.pointerEvents, "none");
            assert.equal(row.querySelector('[aria-hidden="true"]'), null);
            assert.equal(track.style.height, checkbox.parentElement.style.minHeight);
            assert.equal(track.style.backgroundColor, "rgb(249, 249, 249)");
            const mark = track.querySelector("button");
            assert.equal(mark.style.borderTopWidth, "1px");
            near(parseFloat(mark.style.left), mode === "time" ? 400 / 7 : 0);
            near(parseFloat(mark.style.width), mode === "time" ? 800 / 7 : 400 / 3);
            await act(async () => mark.click());
            assert.equal(mounted.registry().registrations.get("text").getValue(), "query-1");
        } finally { await mounted.close(); }
    });
}

test("time selection survives a moving clipping boundary and remains selected when outside the view", async () => {
    const scalability = { temporal_view: { strategy: "composite", default: [
        { strategy: "clipping", clipping_options: { trigger: { type: "time", threshold: 6 } } },
        { strategy: "zoom_in", zoom_in_options: { modes: ["interactions"], visibility: "all-active", trigger: { auto_zoom: false } } },
    ] } };
    const first = withSample(fixture("w1", [1, 3, 5], "single-slider", "time"), 8);
    const second = withSample(fixture("w2", [2, 4, 7], "single-slider", "time"), 8);
    const mounted = await mount({ mode: "time", scalability, first, second, category: null });
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 8, 1);
        await emit(window, "mousemove", -10, 120, 1);
        await emit(window, "mouseup", -10, 120);
        const selected = [...mounted.linked().timeRange];
        for (const time of [9, 10, 16]) {
            await mounted.render({ first: withSample(first, time), second: withSample(second, time) });
            assert.deepEqual(mounted.linked().timeRange, selected);
        }
        assert.equal(mounted.linked().sourceId, "w2");
        assert.match(mounted.container.querySelector('[data-provenance-empty-selection="w1"]').textContent, /outside the current view/);
        assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 1);
    } finally { await mounted.close(); }
});

test("real drag updates other widget points and actual brush before mouseup, without provenance writes", async () => {
    const mounted = await mount({ isolated: fixture("isolated", [1, 3, 5]) });
    try {
        const snapshots = [...mounted.registry().registrations].map(([id, registration]) => [id, JSON.stringify(registration.getProvenance()), registration.getValue()]);
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 155, 1);
        await emit(window, "mousemove", -10, 238, 1);
        assert.deepEqual(values(mounted, "w1"), [30]);
        assert.equal(brush(mounted, "w1").querySelector(".selection").getAttribute("y"), "232");
        assert.equal(brush(mounted, "w1").querySelector(".selection").getAttribute("height"), "0");
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "selected");
        assert.equal(points(mounted, "isolated").length, 4);
        assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 0);
        await emit(window, "mouseup", -10, 238);
        assert.deepEqual(values(mounted, "w1"), [30]);
        assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 1);
        assert.equal(mounted.events.find(event => event.interaction === "brush-end").id, "w2");
        for (const [id, serialized, value] of snapshots) {
            assert.equal(JSON.stringify(mounted.registry().registrations.get(id).getProvenance()), serialized);
            assert.deepEqual(mounted.registry().registrations.get(id).getValue(), value);
        }
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("disabling crossFilter keeps a real drag local to the source", async () => {
    const mounted = await mount({ enabled: false });
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 155, 1);
        await emit(window, "mousemove", -10, 238, 1);
        await emit(window, "mouseup", -10, 238);
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
        assert.deepEqual(values(mounted, "w2"), [20, 30]);
        assert.equal(mounted.linked(), null);
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

const compositeZoom = (actions = [zoom.temporal_view], fallback = []) => ({ temporal_view: {
    strategy: "composite", rules: [{ when: { interactions: { eq: 3 } }, apply: actions }], default: fallback,
} });
const timelineBins = { strategy: "binning", binning_options: { algorithm: "defined_interval", defined_bin_interval: 10 } };

async function mountTemporalControls(initial = {}) {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    let config = { primary: zoom, secondary: zoom, times: [1, 3, 5], ...initial };
    let enabled;
    let linked;
    function Probe() {
        enabled = useCrossFilterEnabled();
        linked = useLinkedSelection();
        return null;
    }
    const widget = (Widget, id, type, times, props = {}) => {
        const provenance = fixture(id, times, type);
        const values = {
            "range-slider": [[0, 30], [10, 30], [10, 40], [20, 40]],
            "radio-group": ["a", "b", "a", "b"],
            dropdown: ["a", "b", "a", "b"],
            multiselect: [["a"], ["b"], ["a", "b"], ["a"]],
        }[type];
        if (values) provenance.data.forEach((record, index) => { record.value = values[index]; });
        return element("div", { key: id, "data-test-widget": id },
            element(ProvenanceButton, { target: id }),
            element(Widget, { id, provenance, freeze: true, scalability: zoom, options: ["a", "b"], ...props }));
    };
    const groups = () => [
        widget(Rangeslider, "range", "range-slider", [2, 4, 7]),
        widget(InputText, "text", "input-text", [2, 4, 7]),
        widget(CheckboxGroup, "checkboxes", "checkbox-group", [2, 4, 7]),
        widget(RadioGroup, "radio", "radio-group", [2, 4, 7]),
        widget(SingleSelectDropdown, "dropdown", "dropdown", [2, 4, 7]),
        widget(MultiSelectDropdown, "multiple", "multiselect", [2, 4, 7]),
        widget(Singleslider, "hidden", "single-slider", [2, 4, 7], { visualize: false }),
        widget(Singleslider, "empty", "single-slider", config.newHistory ? [2, 4, 7] : []),
    ];
    const render = async extra => {
        config = { ...config, ...extra };
        await act(async () => root.render(element(StrictMode, null,
            element(ProvenanceProvider, { crossFilter: config.enabled },
                element(Probe),
                element("div", { "data-test-super": "primary" }, element(SuperProvenanceWidget,
                    { id: "primary", components: ["w1"], default: true, scalability: config.primary })),
                config.secondary && element("div", { "data-test-super": "secondary" }, element(SuperProvenanceWidget,
                    { id: "secondary", components: ["w2"], default: true, scalability: config.secondary })),
                widget(Singleslider, "w1", "single-slider", config.times),
                widget(Singleslider, "w2", "single-slider", [2, 4, 7]),
                ...(config.groups ? groups() : []),
                config.late && widget(Singleslider, "late", "single-slider", [2, 4, 7]),
                element("div", { "data-test-isolated": "true" }, element(ProvenanceProvider, null,
                    widget(Singleslider, "w1", "single-slider", [2, 4, 7])))))));
    };
    await render();
    const supers = (id = "primary") => container.querySelector('[data-test-super="' + id + '"]');
    const toggle = (id, isolated = false) => (isolated ? container.querySelector("[data-test-isolated]") : container)
        .querySelector('[aria-label="Toggle provenance view for ' + id + '"]');
    const control = (label, id) => [...supers(id).querySelectorAll("label")].find(node => node.textContent.trim() === label)
        ?.querySelector('input[type="checkbox"]');
    return { container, render, toggle, enabled: () => enabled, linked: () => linked,
        cross: id => control("Enable cross filtering", id), all: id => control("Open all widget temporal views", id),
        openSuper: async id => click(supers(id).querySelector('[aria-label="Toggle SuperProvenance temporal view"]')),
        close: async () => { await act(async () => root.unmount()); container.remove(); } };
}

const click = async node => act(async () => node.click());

test("Super Temporal controls synchronize the Provider brush without clearing the source range", async () => {
    const mounted = await mountTemporalControls();
    try {
        await mounted.openSuper();
        await mounted.openSuper("secondary");
        assert.equal(mounted.cross().checked, false);
        assert.equal(mounted.all().checked, false);
        await click(mounted.all());
        await click(mounted.cross());
        assert.equal(mounted.cross("secondary").checked, true);
        assert.equal(mounted.all("secondary").checked, true);
        const fullCount = points(mounted, "w1").length;
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 155, 1);
        await emit(window, "mousemove", -10, 238, 1);
        await emit(window, "mouseup", -10, 238);
        assert.equal(mounted.linked()?.sourceId, "w2");
        assert.ok(points(mounted, "w1").length < fullCount);
        const sourceValues = values(mounted, "w2");
        await mounted.openSuper();
        assert.equal(mounted.enabled(), true);
        await mounted.openSuper();
        assert.equal(mounted.cross().checked, true);
        await click(mounted.cross("secondary"));
        assert.equal(mounted.cross().checked, false);
        assert.equal(mounted.linked(), null);
        assert.equal(points(mounted, "w1").length, fullCount);
        assert.deepEqual(values(mounted, "w2"), sourceValues);

        await click(mounted.cross());
        const superVisibleCount = () => mounted.container.querySelectorAll('[data-provenance-super-temporal="primary"] [data-provenance-super-interaction]').length;
        const fullSuperCount = superVisibleCount();
        await emit(brush(mounted, "primary").querySelector(".overlay"), "mousedown", 160, 12, 1);
        await emit(window, "mousemove", 245, 12, 1);
        await emit(window, "mouseup", 245, 12);
        assert.equal(mounted.linked()?.sourceId, "primary");
        const zoomedSuperCount = superVisibleCount();
        assert.ok(zoomedSuperCount < fullSuperCount);
        await mounted.openSuper();
        await click(mounted.cross("secondary"));
        assert.equal(mounted.linked(), null);
        await mounted.openSuper();
        assert.equal(superVisibleCount(), zoomedSuperCount);
    } finally { await mounted.close(); }
});

test("Super cross filtering follows the active zoom action and restores the host setting", async () => {
    const delayed = { ...zoom.temporal_view, zoom_in_options: { visibility: "after-trigger", trigger: { threshold: 100 } } };
    const off = { ...zoom.temporal_view, zoom_in_options: { visibility: "off" } };
    const mounted = await mountTemporalControls({ primary: compositeZoom([zoom.temporal_view]), secondary: null, times: [1, 3] });
    try {
        await mounted.openSuper();
        assert.equal(mounted.cross(), undefined);
        assert.equal(mounted.all().checked, false);
        await mounted.render({ times: [1, 3, 5] });
        assert.equal(mounted.cross().checked, false);
        await click(mounted.cross());
        assert.equal(mounted.enabled(), true);
        await mounted.render({ times: [1, 3] });
        assert.equal(mounted.cross(), undefined);
        assert.equal(mounted.enabled(), false);
        await mounted.render({ primary: { temporal_view: delayed } });
        assert.equal(mounted.cross().checked, false);
        assert.equal(brush(mounted, "primary"), null);
        await mounted.render({ enabled: true });
        assert.equal(mounted.cross().checked, true);
        await click(mounted.cross());
        assert.equal(mounted.enabled(), false);
        await mounted.render({ primary: { temporal_view: off } });
        assert.equal(mounted.cross(), undefined);
        assert.equal(mounted.enabled(), true);
    } finally { await mounted.close(); }
});

test("Super open all includes unlisted and newly eligible widgets, and closes previously manual views", async () => {
    const mounted = await mountTemporalControls({ groups: true, secondary: null });
    const ids = ["w1", "w2", "range", "text", "checkboxes", "radio", "dropdown", "multiple"];
    const state = id => mounted.toggle(id)?.dataset.provenanceState;
    const panel = id => mounted.container.querySelector('[data-provenance-temporal-panel="' + id + '"]');
    const menu = id => mounted.container.querySelector('[data-test-widget="' + id + '"] [aria-expanded]');
    try {
        await click(mounted.toggle("w1"));
        assert.equal(state("w1"), "temporal");
        assert.equal(mounted.toggle("w1", true).dataset.provenanceState, "aggregate");
        await mounted.openSuper();
        await click(mounted.all());
        for (const id of ids) assert.equal(state(id), "temporal", id);
        assert.equal(panel("range").hidden, false);
        assert.equal(panel("text").hidden, false);
        for (const id of ["checkboxes", "radio", "dropdown", "multiple"]) {
            assert.ok(mounted.container.querySelector('[data-test-widget="' + id + '"] [data-provenance-open="true"]'), id);
        }
        for (const id of ["dropdown", "multiple"]) assert.equal(menu(id).getAttribute("aria-expanded"), "true", id);
        assert.equal(state("empty"), "disabled");
        assert.equal(state("hidden"), undefined);
        assert.equal(mounted.toggle("w1", true).dataset.provenanceState, "aggregate");
        await mounted.render({ late: true, newHistory: true });
        for (const id of ["late", "empty"]) assert.equal(state(id), "temporal", id);
        await click(mounted.all());
        for (const id of [...ids, "late", "empty"]) assert.equal(state(id), "aggregate", id);
        for (const id of ["dropdown", "multiple"]) assert.equal(menu(id).getAttribute("aria-expanded"), "false", id);
        await click(mounted.toggle("w1"));
        assert.equal(state("w1"), "temporal");
        assert.equal(mounted.all().checked, false);
    } finally { await mounted.close(); }
});

for (const mode of ["interaction", "time"]) {
    for (const [id, type, provenanceKey, propsKey] of [
        ["text", "input-text", "text", "textProps"],
        ["w3", "checkbox-group", "category", "categoryProps"],
    ]) test(`composite ${type} in ${mode} publishes a real drag and releases it when leaving zoom`, async () => {
        const provenance = fixture(id, [2, 4, 7], type, mode);
        const mounted = await mount({ mode, first: fixture("w1", [1, 3, 5], "single-slider", mode), second: null, category: null,
            [provenanceKey]: provenance, [propsKey]: { scalability: compositeZoom([timelineBins, zoom.temporal_view], [timelineBins]) } });
        const counts = () => [...mounted.container.querySelectorAll('[data-provenance-timeline-bar][data-provenance-bin-count]')]
            .reduce((sum, mark) => sum + Number(mark.dataset.provenanceBinCount), 0);
        const drag = async () => {
            await emit(brush(mounted, id).querySelector(".overlay"), "mousedown", 180, 12, 1);
            await emit(window, "mousemove", 335, 12, 1);
        };
        try {
            const snapshot = JSON.stringify(mounted.registry().registrations.get(id).getProvenance());
            const fullCount = points(mounted, "w1").length;
            assert.equal(counts(), 3);
            await drag();
            assert.equal(mounted.linked()?.sourceId, id);
            assert.equal(mounted.linked()?.mode, mode);
            assert.ok(points(mounted, "w1").length < fullCount);
            assert.ok(counts() > 0 && counts() < 3);
            assert.equal(mounted.events.filter(event => event.interaction === "brush-end").length, 0);
            await emit(window, "mouseup", 335, 12);
            assert.equal(JSON.stringify(mounted.registry().registrations.get(id).getProvenance()), snapshot);
            assert.equal(mounted.changes.length, 0);

            const overlay = brush(mounted, id).querySelector(".overlay");
            await emit(overlay, "mousedown", 10, 12, 1);
            await emit(window, "mouseup", 10, 12);
            assert.equal(mounted.linked(), null);
            assert.equal(counts(), 3);
            assert.equal(points(mounted, "w1").length, fullCount);

            await drag();
            await emit(window, "mouseup", 335, 12);
            const appended = fixture(id, [2, 4, 7, 9], type, mode);
            await mounted.render({ [provenanceKey]: appended });
            assert.equal(mounted.linked(), null);
            assert.equal(points(mounted, "w1").length, fullCount);
            assert.equal(counts(), 4);
        } finally { await mounted.close(); }
    });
}

test("composite automatic zoom is local and disabling the Provider releases manual zoom", async () => {
    const text = fixture("text", [2, 4, 7], "input-text");
    const automatic = { ...zoom.temporal_view, zoom_in_options: { ...zoom.temporal_view.zoom_in_options,
        trigger: { threshold: 2, auto_zoom: true } } };
    const mounted = await mount({ text, textProps: { scalability: compositeZoom([timelineBins, automatic]) } });
    try {
        const fullCount = points(mounted, "w1").length;
        const bins = () => mounted.container.querySelectorAll('[data-text-mode="binning"] [data-provenance-bin-count]');
        assert.equal(bins().length, 2);
        assert.equal(mounted.linked(), null);
        await emit(brush(mounted, "text").querySelector(".overlay"), "mousedown", 180, 12, 1);
        await emit(window, "mousemove", 335, 12, 1);
        await emit(window, "mouseup", 335, 12);
        assert.equal(mounted.linked()?.sourceId, "text");
        assert.equal(bins().length, 1);
        assert.ok(points(mounted, "w1").length < fullCount);
        await mounted.render({ enabled: false });
        assert.equal(mounted.linked(), null);
        assert.equal(points(mounted, "w1").length, fullCount);
        assert.equal(bins().length, 1);
    } finally { await mounted.close(); }
});

test("receiving composite text bins keep their geometry and count only matching records", async () => {
    const text = fixture("text", [2, 4, 7], "input-text", "time");
    for (const record of text.data.slice(1)) record.value = "same";
    const mounted = await mount({ text, mode: "time", textProps: { scalability: compositeZoom([timelineBins, zoom.temporal_view]) } });
    const bin = () => mounted.container.querySelector('[data-text-mode="binning"] [data-provenance-bin-count]');
    try {
        assert.equal(bin().dataset.provenanceBinCount, "3");
        const { left, width } = bin().style;
        await mounted.publish([origin + 3500, origin + 4500]);
        assert.equal(bin().dataset.provenanceBinCount, "1");
        assert.equal(bin().style.left, left);
        assert.equal(bin().style.width, width);
        await mounted.publish([origin + 4500, origin + 5500]);
        assert.equal(bin(), null);
        await mounted.publish(null);
        assert.equal(bin().dataset.provenanceBinCount, "3");
    } finally { await mounted.close(); }
});

test("receiving composite text smoothing respects clipping and linked time selections", async () => {
    const text = fixture("text", [2, 4, 7, 9], "input-text", "time");
    const clipping = { strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 3 } } };
    const smoothing = { strategy: "smoothing", smoothing_options: { method: { type: "gaussian" }, trigger: { threshold: 4 } } };
    const mounted = await mount({ text, mode: "time", textProps: { scalability: {
        temporal_view: { strategy: "composite", default: [clipping, zoom.temporal_view, smoothing] },
    } } });
    const rows = () => [...mounted.container.querySelectorAll('[data-text-mode="trajectory"] [data-provenance-temporal-value]')]
        .map(row => row.dataset.provenanceTemporalValue);
    try {
        const snapshot = JSON.stringify(mounted.registry().registrations.get("text").getProvenance());
        assert.deepEqual(rows(), ["query-4", "query-3", "query-2"]);
        await mounted.publish([origin + 1000, origin + 8000]);
        assert.deepEqual(rows(), ["query-3", "query-2"]);
        assert.ok(mounted.container.querySelector('[data-text-trajectory="gaussian"]'));
        await mounted.publish(null);
        assert.deepEqual(rows(), ["query-4", "query-3", "query-2"]);
        assert.equal(JSON.stringify(mounted.registry().registrations.get("text").getProvenance()), snapshot);
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("default slider bins coexist with a composite temporal view", async () => {
    const mounted = await mount({ category: null, scalability: {
        temporal_view: { strategy: "composite", default: [zoom.temporal_view] },
    } });
    try {
        assert.ok(mounted.container.querySelector('[data-provenance-aggregate-bin]'));
        assert.ok(brush(mounted, "w1"));
        await mounted.publish(interactionSelection("w2", 2, 3));
        assert.deepEqual(values(mounted, "w1"), [30]);
        assert.ok(mounted.container.querySelector('[data-provenance-aggregate-bin]'));
    } finally { await mounted.close(); }
});

test("SingleSlider bins replace the original marks, connect centers and restore the latest real value", async () => {
    const binning = { strategy: "binning", binning_options: { defined_bin_interval: 2 } };
    const mounted = await mount({ first: fixture("w1", [1, 2, 3, 4, 5]), second: null, category: null,
        freeze: false, scalability: { temporal_view: binning } });
    try {
        const marks = [...mounted.container.querySelectorAll("[data-provenance-temporal-bin-point]")];
        const bubbles = [...mounted.container.querySelectorAll("[data-provenance-temporal-bin-bubble]")];
        const lines = [...mounted.container.querySelectorAll("[data-provenance-temporal-line]")];
        assert.equal(points(mounted, "w1").length, 0);
        assert.deepEqual(marks.map(mark => mark.getAttribute("cx")), ["15%", "35%", "50%"]);
        const fills = [0.25, 0.75, 1].map(recency => interpolateOranges(0.3 + 0.7 * recency));
        assert.deepEqual(marks.map(mark => mark.getAttribute("fill")), fills);
        assert.ok(marks.every(mark => mark.getAttribute("stroke") === "#495057" && mark.getAttribute("stroke-width") === "1"));
        assert.deepEqual(bubbles.map(bubble => bubble.getAttribute("fill")), fills);
        assert.ok(bubbles.every(bubble => bubble.getAttribute("fill-opacity") === "0.2"));
        assert.deepEqual([...brush(mounted, "w1").querySelectorAll("g text")].map(label => label.textContent), ["1", "3", "5"]);
        assert.equal(lines.length, 2);
        assert.equal(lines[0].getAttribute("y1"), marks[0].getAttribute("cy"));
        assert.equal(lines[0].getAttribute("y2"), marks[1].getAttribute("cy"));
        near(bubbles[0].getAttribute("r"), 46.8);
        near(bubbles[2].getAttribute("r"), 23.4);
        assert.equal(marks[0].ownerSVGElement.nextElementSibling, null);
        await emit(marks[0], "mouseover", 100, 100);
        assert.match(document.querySelector('[role="tooltip"]').textContent, /Interactions: 1.2\nCount: 2\nMean: 15/);
        await emit(marks[0], "mouseout", 100, 100);
        assert.equal(document.querySelector('[role="tooltip"]'), null);
        await act(async () => marks[0].dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
        assert.equal(mounted.registry().registrations.get("w1").getValue(), 20);
        await mounted.render({ scalability: { temporal_view: { strategy: "composite", default: [binning] } } });
        assert.equal(mounted.container.querySelectorAll("[data-provenance-temporal-bin-point]").length, 0);
        const rawPoint = points(mounted, "w1")[0].querySelector("span");
        assert.equal(rawPoint.style.boxSizing, "border-box");
        assert.equal(2 * Number(marks[0].getAttribute("r")) + Number(marks[0].getAttribute("stroke-width")),
            parseFloat(rawPoint.style.width));
    } finally { await mounted.close(); }
});

test("RangeSlider time bins connect both endpoint means across empty bins", async () => {
    const first = fixture("w1", [1, 2, 3, 8, 10], "range-slider", "time");
    first.data = first.data.map(record => ({ ...record, value: [record.value, record.value + 20] }));
    const mounted = await mount({ first, firstWidget: Rangeslider, second: null, category: null, mode: "time",
        scalability: { temporal_view: { strategy: "binning", binning_options: { defined_bin_interval: 4 } } } });
    try {
        const marks = [...mounted.container.querySelectorAll("[data-provenance-temporal-bin-point]")];
        const bubbles = [...mounted.container.querySelectorAll("[data-provenance-temporal-bin-bubble]")];
        assert.deepEqual(marks.map(mark => mark.getAttribute("cx")), ["20%", "40%", "45%", "65%"]);
        const fills = [0.65, 0.65, 1, 1].map(interpolateOranges);
        assert.deepEqual(marks.map(mark => mark.getAttribute("fill")), fills);
        assert.deepEqual(bubbles.map(bubble => bubble.getAttribute("fill")), fills);
        const lines = [...mounted.container.querySelectorAll("[data-provenance-temporal-line]")];
        assert.deepEqual(lines.map(line => line.dataset.provenanceTemporalLine), ["low", "high"]);
        for (const [index, line] of lines.entries()) {
            assert.deepEqual([line.getAttribute("x1"), line.getAttribute("y1")],
                [marks[index].getAttribute("cx"), marks[index].getAttribute("cy")]);
            assert.deepEqual([line.getAttribute("x2"), line.getAttribute("y2")],
                [marks[index + 2].getAttribute("cx"), marks[index + 2].getAttribute("cy")]);
        }
        assert.deepEqual([...brush(mounted, "w1").querySelectorAll("g text")].map(label => label.textContent), ["0s", "4s", "8s"]);
        near(bubbles[0].getAttribute("r"), 35.1);
        near(bubbles[2].getAttribute("r"), 23.4);
        assert.match(marks[3].dataset.provenanceTooltipContent, /Time: 8.10s\nCount: 2\nMean: 45.65/);
    } finally { await mounted.close(); }
});

for (const [name, Widget] of [["radio group", RadioGroup], ["single-select dropdown", SingleSelectDropdown]]) {
    test(`${name} bins keep their boundaries when filtered; dropdown rows remain selectable`, async () => {
        const widgetType = Widget === SingleSelectDropdown ? "dropdown" : "radio-group";
        const category = { ...fixture("w3", [2, 4, 6], widgetType), data: ["a", "b", null, "b"].map((value, index) => ({
            value, timestamp: stamp(index * 2), kind: index ? "interaction" : "baseline", source: index ? "user" : "initial",
        })) };
        const mounted = await mount({ category, categoryWidget: Widget, freeze: false, categoryProps: {
            scalability: { temporal_view: { strategy: "binning" } },
        } });
        try {
            const scope = Widget === SingleSelectDropdown ? document : mounted.container;
            const bin = () => scope.querySelector('[data-provenance-bin-count][data-provenance-temporal-value="b"]');
            assert.equal(bin().dataset.provenanceBinCount, "2");
            const { left, width } = bin().style;
            await mounted.publish([origin + 5000, origin + 7000]);
            assert.equal(bin().dataset.provenanceBinCount, "1");
            assert.equal(bin().style.left, left);
            assert.equal(bin().style.width, width);
            assert.equal(bin().style.height, "50%");
            await mounted.publish(null);
            assert.equal(bin().dataset.provenanceBinCount, "2");
            if (Widget === SingleSelectDropdown) {
                const prior = mounted.registry().registrations.get("w3").getValue();
                await act(async () => bin().click());
                assert.equal(mounted.registry().registrations.get("w3").getValue(), prior);
                const row = [...scope.querySelectorAll(".p-dropdown-item")].find(option => option.querySelector('[data-provenance-option="a"]'));
                assert.ok(row);
                await act(async () => row.click());
                assert.equal(mounted.registry().registrations.get("w3").getValue(), "a");
            }
        } finally { await mounted.close(); }
    });
}

for (const [widgetType, Widget] of [["checkbox-group", CheckboxGroup], ["multiselect", MultiSelectDropdown]]) {
    for (const mode of ["interaction", "time"]) test(widgetType + " " + mode + " bins count each selected row but do not restore history", async () => {
        const category = fixture("w3", [1, 2, 3, 4], widgetType, mode);
        const states = [[], ["a", "b"], ["b"], [], ["a"]];
        category.data.forEach((record, i) => { record.value = states[i]; });
        const mounted = await mount({ mode, category, categoryWidget: Widget, freeze: false, categoryProps: {
            scalability: { temporal_view: { strategy: "binning", binning_options: {
                algorithm: "defined_interval", defined_bin_interval: 5,
            } } },
        } });
        try {
            const bins = key => [...document.querySelectorAll(`[data-provenance-bin-count][data-provenance-temporal-value="${key}"]`)];
            assert.deepEqual(bins("a").map(el => el.dataset.provenanceBinCount), ["2"]);
            assert.deepEqual(bins("b").map(el => el.dataset.provenanceBinCount), ["2"]);
            await mounted.publish([origin + 2000, origin + 2500]);
            assert.equal(bins("a").length, 0);
            assert.equal(bins("b")[0].dataset.provenanceBinCount, "1");
            await mounted.publish(null);
            const previous = mounted.registry().registrations.get("w3").getValue();
            await act(async () => bins("b")[0].click());
            assert.equal(bins("b").length, 1);
            assert.equal(mounted.changes.length, 0);
            assert.deepEqual(mounted.registry().registrations.get("w3").getValue(), previous);
        } finally { await mounted.close(); }
    });
}

test("every standalone text timeline shows the same light track behind each term", async () => {
    const mounted = await mount({ text: fixture("text", [1, 3, 5], "input-text") });
    try {
        for (const strategy of ["none", "zoom_in", "clipping", "smoothing", "binning"]) {
            await mounted.render({ textProps: { scalability: { temporal_view: { strategy } } } });
            const tracks = mounted.container.querySelectorAll('[data-provenance-selection-track="text"]');
            assert.equal(tracks.length, 3, strategy);
            for (const track of tracks) {
                assert.equal(track.parentElement.style.paddingInline, "8px");
                assert.equal(track.style.backgroundColor, "rgb(249, 249, 249)");
                if (strategy === "binning") assert.equal(track.firstElementChild.style.background, "transparent");
            }
        }
    } finally { await mounted.close(); }
});

test("text smoothing wraps complete names over full-width tracks in a bounded list", async () => {
    const text = fixture("text", Array.from({ length: 14 }, (_, i) => i + 1), "input-text", "time");
    text.data[1].value = "London hotels";
    text.data[2].value = "London hotels near " + "Paddington".repeat(10);
    const mounted = await mount({ mode: "time", text, textProps: { scalability: { temporal_view: { strategy: "smoothing" } } } });
    try {
        const list = mounted.container.querySelector('[data-text-mode="trajectory"]');
        assert.equal(list.style.overflowY, "auto");
        assert.ok(parseFloat(list.style.maxHeight) > 0);
        const rows = [...list.querySelectorAll("[data-provenance-temporal-value]")];
        assert.equal(rows.length, 14);
        for (const row of rows.slice(-2)) {
            const label = row.firstElementChild;
            const track = row.querySelector("[data-provenance-selection-track]");
            assert.equal(label.textContent, row.dataset.provenanceTemporalValue);
            assert.equal(label.style.overflowWrap, "anywhere");
            assert.equal(label.style.textOverflow, "");
            assert.equal(track.style.marginLeft, "");
            assert.equal(track.style.insetInline, row.style.paddingInline);
        }
    } finally { await mounted.close(); }
});

test("text smoothing connects submissions without icons and respects cross-filtering", async () => {
    const mounted = await mount({
        text: fixture("text", [1, 5, 9], "input-text"),
        textProps: { scalability: {
            temporal_view: { strategy: "smoothing" },
            aggregate_view: { strategy: "binning" },
        } },
    });
    try {
        const track = () => mounted.container.querySelector('[data-provenance-chart-target="text"][data-text-mode="trajectory"]');
        const labels = [...track().querySelectorAll('[data-provenance-temporal-value]')];
        assert.deepEqual(labels.map(row => row.dataset.provenanceTemporalValue), ["query-3", "query-2", "query-1"]);
        assert.equal(labels[0].querySelector('[aria-hidden="true"]'), null);
        assert.equal(track().querySelectorAll('[data-text-trajectory="connected"] g path').length, 3);
        assert.equal(brush(mounted, "text"), null);
        await mounted.publish([origin + 4000, origin + 7000]);
        const rows = [...track().querySelectorAll('[data-provenance-temporal-value]')];
        assert.deepEqual(rows.map(row => row.dataset.provenanceTemporalValue), ["query-2"]);
        assert.equal(rows[0].tagName, "DIV");
        assert.equal(mounted.changes.length, 0);
        await mounted.publish(null);
        assert.equal(track().querySelectorAll('[data-provenance-temporal-value]').length, 3);
    } finally { await mounted.close(); }
});

for (const mode of ["interaction", "time"]) {
    test("text bins remain read-only in " + mode + " mode even when raw history can restore", async () => {
        const text = fixture("text", [1, 2, 3, 4], "input-text", mode);
        text.data[2].value = "query-1";
        const scalability = { temporal_view: { strategy: "binning" } };
        const mounted = await mount({ mode, text, freeze: false, textProps: { scalability } });
        try {
            const scope = mounted.container.querySelector('[data-text-mode="binning"]');
            const row = () => scope.querySelector('div[data-provenance-temporal-value="query-1"]');
            const bins = () => row().querySelectorAll("[data-provenance-bin-count]");
            assert.equal(bins()[0].dataset.provenanceBinCount, "2");
            await act(async () => bins()[0].click());
            assert.equal(bins().length, 1);
            assert.equal(bins()[0].hasAttribute("tabindex"), false);
            assert.equal(mounted.changes.length, 0);
            await mounted.render({ textProps: { temporalHistoryRestore: true, scalability: { temporal_view: {
                strategy: "binning", binning_options: { algorithm: "defined_interval", defined_bin_interval: 1 },
            } } } });
            assert.equal(bins().length, 2);
            const previous = mounted.registry().registrations.get("text").getValue();
            await act(async () => bins()[0].click());
            assert.equal(mounted.registry().registrations.get("text").getValue(), previous);
        } finally { await mounted.close(); }
    });
}

test("external linked selections cannot bring clipped records back into bins", async () => {
    const scalability = { temporal_view: { strategy: "composite", default: [
        { strategy: "binning", binning_options: { defined_bin_interval: 10 } },
        { strategy: "clipping", clipping_options: { trigger: { threshold: 2 } } },
        zoom.temporal_view,
    ] } };
    const mounted = await mount({ mode: "time", scalability,
        category: fixture("w3", [1, 2, 3, 4], "checkbox-group", "time"),
        text: fixture("text", [1, 2, 3, 4], "input-text", "time") });
    const counts = () => [...mounted.container.querySelectorAll('[data-provenance-timeline-bar][data-provenance-bin-count]')]
        .reduce((total, mark) => total + Number(mark.dataset.provenanceBinCount), 0);
    try {
        assert.equal(counts(), 4);
        await mounted.publish([origin + 1000, origin + 2500]);
        assert.equal(counts(), 0);
        await mounted.publish([origin + 1500, origin + 3500]);
        assert.equal(counts(), 2);
        await mounted.publish(null);
        assert.equal(counts(), 4);
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("text bins and smoothing preserve the recency colors of the plain timeline", async () => {
    const text = fixture("text", [1, 2, 3, 4, 5, 6], "input-text");
    text.data.forEach((r, i) => { r.value = i === 4 ? "other" : "repeat"; });
    const props = strategy => ({ textProps: { scalability: { temporal_view: { strategy } } } });
    const mounted = await mount({ text, ...props("none") });
    try {
        const row = () => mounted.container.querySelector('div[data-provenance-temporal-value="repeat"]');
        const colors = [...row().querySelectorAll("[data-provenance-selection-track] > span")].map(m => m.style.backgroundColor);
        assert.equal(new Set(colors).size, 5);
        await mounted.render(props("binning"));
        const bins = () => [...row().querySelectorAll("[data-provenance-bin-count]")];
        assert.equal(bins().length, 2);
        assert.deepEqual(bins().map(bin => bin.style.backgroundColor), [colors[3], colors[4]]);
        await mounted.render(props("smoothing"));
        const dots = [...mounted.container.querySelectorAll("[data-text-trajectory] g path")];
        assert.deepEqual(dots.filter((_, i) => i !== 3).map(dot => dot.getAttribute("stroke")), colors);
        await mounted.publish([origin + 2000, origin + 2500]);
        assert.equal(mounted.container.querySelector("[data-text-trajectory] g path").getAttribute("stroke"), colors[1]);
        await mounted.render(props("binning"));
        assert.equal(bins()[0].style.backgroundColor, colors[1]);
        await mounted.render(props("none"));
        assert.equal(row().querySelector("[data-provenance-selection-track] > span").style.backgroundColor, colors[1]);
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("text smoothing uses the chosen method and threshold without moving the raw submissions", async () => {
    const text = fixture("text", Array.from({ length: 100 }, (_, i) => i + 1), "input-text");
    text.data.forEach((r, i) => { r.value = String((i * i + i % 7) % 5); });
    const mounted = await mount({ text, textProps: { scalability: { temporal_view: { strategy: "smoothing" } } } });
    try {
        const plot = () => mounted.container.querySelector("[data-text-trajectory]");
        const marks = () => [...plot().querySelectorAll("g path")].map(path => path.getAttribute("d")).join("");
        const raw = marks();
        assert.equal(raw.match(/M/g).length, 100);
        const render = async (type, options, threshold = 100) => {
            await mounted.render({ textProps: { scalability: { temporal_view: { strategy: "smoothing",
                smoothing_options: { method: { type, options }, trigger: { type: "interaction", threshold } },
            } } } });
            assert.equal(brush(mounted, "text"), null);
            assert.equal(marks(), raw);
            assert.equal(plot().dataset.textTrajectory, threshold > 100 ? "connected" : type);
            const d = plot().querySelector("path").getAttribute("d");
            assert.doesNotMatch(d, /NaN|Infinity/);
            return d;
        };
        await render("gaussian", { sigma: 2 }, 101);
        for (const [type, a, b] of [
            ["gaussian", { sigma: 1 }, { sigma: 3 }],
            ["savgol", { window_size: 5, degree: 3 }, { window_size: 9, degree: 3 }],
            ["bspline", { knot_spacing: 4 }, { knot_spacing: 12 }],
        ]) assert.notEqual(await render(type, a), await render(type, b));
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("default text history is read-only and restoration can be enabled", async () => {
    const mounted = await mount({ freeze: false, text: fixture("text", [1, 5, 9], "input-text") });
    const historicalValue = () => mounted.container.querySelector('[data-provenance-chart-target="text"] [data-provenance-temporal-value="query-1"] [data-provenance-selection-track] > *');
    try {
        assert.equal(historicalValue().tagName, "SPAN");
        await mounted.render({ textProps: { temporalHistoryRestore: true } });
        assert.equal(historicalValue().tagName, "BUTTON");
        await act(async () => historicalValue().click());
        const registration = mounted.registry().registrations.get("text");
        assert.equal(registration.getValue(), "query-1");
        assert.equal(registration.getProvenance().data.at(-1).value, "query-1");
    } finally { await mounted.close(); }
});

test("empty and single selections do not become full history; clear resets all linked ranges", async () => {
    const mounted = await mount();
    try {
        await mounted.publish(interactionSelection("w2", 2, 2));
        assert.deepEqual(values(mounted, "w1"), []);
        assert.match(mounted.container.querySelector('[data-provenance-empty-selection="w1"]').textContent, /No Single Slider interactions in the selected range/);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "empty");
        assert.equal(mounted.container.querySelectorAll('[data-widget-id="w3"] [data-provenance-timeline-bar]').length, 0);
        await mounted.publish(interactionSelection("w2", 2, 3));
        assert.deepEqual(values(mounted, "w1"), [30]);
        const categoryBars = mounted.container.querySelectorAll('[data-widget-id="w3"] [data-provenance-timeline-bar]');
        assert.equal(categoryBars.length, 1);
        assert.equal(categoryBars[0].style.width, "100%");
        await mounted.publish(null);
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, undefined);
    } finally { await mounted.close(); }
});

test("time ranges filter real histories and text entries; disabling restores ordinary views", async () => {
    const mounted = await mount({ mode: "time", text: fixture("text", [1, 5, 9], "input-text", "time") });
    try {
        await mounted.publish([origin + 4000, origin + 7000]);
        assert.deepEqual(values(mounted, "w1"), [30]);
        assert.deepEqual(values(mounted, "w2"), [20, 30]);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "selected");
        const text = mounted.container.querySelector('[data-provenance-chart-target="text"]').textContent;
        assert.match(text, /query-2/);
        assert.doesNotMatch(text, /query-1|query-3/);
        await mounted.render({ enabled: false });
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
    } finally { await mounted.close(); }
});

test("Super receives and publishes underlying interaction identities without duplicates", async () => {
    const interactions = ["w1", "w2", "w1", "w2", "w1", "w3", "w2"].map((widgetId, position) => ({ widgetId,
        time: new Date(stamp(position + 1)), index: widgetId === "w1" ? [2, 3, 4][[0, 2, 4].indexOf(position)]
            : widgetId === "w2" ? [2, 3, 4][[1, 3, 6].indexOf(position)] : 2, color: "orange" }));
    const mounted = await mount({ super: interactions });
    try {
        await mounted.publish(interactionSelection("w2", 2, 3));
        assert.equal(mounted.container.querySelectorAll("[data-provenance-super-interaction]").length, 4);
        assert.ok(brush(mounted, "super").querySelector(".selection").getAttribute("width") > 0);
        await emit(brush(mounted, "super").querySelector(".overlay"), "mousedown", 175, 12, 1);
        await emit(window, "mousemove", 399, 12, 1);
        await emit(window, "mouseup", 399, 12);
        assert.equal(mounted.linked().sourceId, "super");
        assert.equal(mounted.linked().keys.size, 4);
        assert.deepEqual(values(mounted, "w1"), [30]);
    } finally { await mounted.close(); }
});

test("source unmount and history replacement clear selection; appends preserve endpoint identities", async () => {
    const mounted = await mount();
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 155, 1);
        await emit(window, "mousemove", -10, 238, 1);
        await emit(window, "mouseup", -10, 238);
        await mounted.render({ first: fixture("w1", [1, 3, 5, 9]) });
        assert.deepEqual(values(mounted, "w1"), [30]);
        await mounted.render({ second: null });
        assert.equal(mounted.linked(), null);
        assert.equal(points(mounted, "w1").length, 5);
    } finally { await mounted.close(); }
});

test("source history replacement invalidates an active selection", async () => {
    const mounted = await mount();
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 155, 1);
        await emit(window, "mousemove", -10, 238, 1);
        await emit(window, "mouseup", -10, 238);
        await mounted.render({ second: fixture("w2", [2, 4]) });
        assert.equal(mounted.linked(), null);
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
    } finally { await mounted.close(); }
});

test("categorical drag takes ownership and source reset releases the real selection", async () => {
    const mounted = await mount({ category: fixture("w3", [1, 4, 7], "checkbox-group") });
    try {
        await mounted.publish(interactionSelection("w2", 2, 3));
        await emit(brush(mounted, "w3").querySelector(".overlay"), "mousedown", 180, 12, 1);
        await emit(window, "mousemove", 399, 12, 1);
        assert.equal(mounted.linked().sourceId, "w3");
        assert.deepEqual(values(mounted, "w1"), [30]);
        await emit(window, "mouseup", 399, 12);
        await emit(brush(mounted, "w3").querySelector(".overlay"), "mousedown", 20, 12, 1);
        await emit(window, "mouseup", 20, 12);
        assert.equal(mounted.linked(), null);
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
    } finally { await mounted.close(); }
});

test("clipping distinguishes off-screen matching interactions from empty global matches", async () => {
    const clipping = { temporal_view: { strategy: "composite", default: [
        { strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 2 } } },
        { strategy: "zoom_in", zoom_in_options: { modes: ["interactions"], visibility: "all-active", trigger: { auto_zoom: false } } },
    ] } };
    const mounted = await mount({ scalability: clipping, second: fixture("w2", [0.5, 1.5, 7]), category: fixture("w3", [1, 3, 5, 8, 10], "checkbox-group") });
    try {
        await mounted.publish(interactionSelection("w2", 1, 2));
        assert.match(mounted.container.querySelector('[data-provenance-empty-selection="w1"]').textContent, /outside the current view/);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "outside");
        await mounted.publish(interactionSelection("w2", 2, 3));
        assert.deepEqual(values(mounted, "w1"), [20, 30]);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "outside");
        await mounted.publish(interactionSelection("w2", 2, 2));
        assert.match(mounted.container.querySelector('[data-provenance-empty-selection="w1"]').textContent, /No interactions/);
    } finally { await mounted.close(); }
});

test("interaction focus projects onto a categorical time axis using the selected timestamps", async () => {
    const mounted = await mount({ category: fixture("w3", [1, 6, 9], "checkbox-group", "time"), categoryProps: { mode: "time" } });
    try {
        await mounted.publish(interactionSelection("w2", 2, 3));
        const selection = brush(mounted, "w3").querySelector(".selection");
        assert.ok(Math.abs(Number(selection.getAttribute("x")) - 400 * 6 / 9) < 0.01);
        assert.equal(selection.getAttribute("width"), "0");
    } finally { await mounted.close(); }
});

test("selecting the entire vertical brush clears the global restriction", async () => {
    const mounted = await mount();
    try {
        await mounted.publish(interactionSelection("w2", 2, 3));
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 0, 1);
        await emit(window, "mousemove", -10, 240, 1);
        await emit(window, "mouseup", -10, 240);
        assert.equal(mounted.linked(), null);
        assert.deepEqual(values(mounted, "w1"), [0, 10, 20, 30]);
    } finally { await mounted.close(); }
});

test("same timestamp live insertions retain their actual global order", async () => {
    const mounted = await mount({ freeze: false, first: fixture("w1", []), second: fixture("w2", []), category: null });
    const realNow = Date.now;
    try {
        Date.now = () => origin + 10000;
        await act(async () => {
            mounted.registry().registrations.get("w2").setValue(10);
            mounted.registry().registrations.get("w1").setValue(10);
            mounted.registry().registrations.get("w2").setValue(20);
            mounted.registry().registrations.get("w1").setValue(20);
        });
        await mounted.publish(interactionSelection("w2", 1, 2));
        assert.deepEqual(mounted.linked().sequence.map(entry => entry.widgetId), ["w2", "w1", "w2", "w1"]);
        assert.deepEqual(values(mounted, "w1"), [10]);
    } finally { Date.now = realNow; await mounted.close(); }
});

test("linked notices name the receiving widgets and wait for mouseup", async () => {
    const mounted = await mount({ first: fixture("w1", [1, 5, 8]), text: fixture("text", [1, 7], "input-text") });
    const notice = id => mounted.container.querySelector(`[data-provenance-empty-selection="${id}"]`);
    try {
        await emit(brush(mounted, "w2").querySelector(".overlay"), "mousedown", -10, 65, 1);
        await emit(window, "mousemove", -10, 161, 1);
        assert.equal(brush(mounted, "w3").dataset.provenanceSelectionState, "empty");
        for (const id of ["w1", "w3", "text"]) assert.equal(notice(id), null);
        await emit(window, "mouseup", -10, 161);
        for (const [id, name] of [["w1", "Single Slider"], ["w3", "Checkbox"], ["text", "Input Text"]]) {
            assert.equal(notice(id)?.textContent, `No ${name} interactions in the selected range`);
        }
        await mounted.publish(null);
        assert.equal(notice("w3"), null);
    } finally { await mounted.close(); }
});

test("standalone text clipping shows retained searches without an axis", async () => {
    const text = fixture("text", [1, 2, 3, 4, 5], "input-text");
    text.data[5].value = "query-3";
    const mounted = await mount({ text, textProps: { scalability: { temporal_view: {
        strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 3 } },
    } } } });
    try {
        const panel = mounted.container.querySelector('[data-provenance-temporal-panel="text"]');
        const rows = panel.querySelectorAll("[data-provenance-temporal-value]");
        assert.deepEqual([...rows].map(r => r.dataset.provenanceTemporalValue).sort(), ["query-3", "query-4"]);
        assert.equal(panel.querySelectorAll("[data-provenance-selection-track] > span").length, 3);
        assert.equal(panel.querySelector("[data-provenance-zoom-axis]"), null);
        assert.equal(brush(mounted, "text"), null);
        assert.equal(mounted.changes.length, 0);
    } finally { await mounted.close(); }
});

test("horizontal zoom labels leave space for the last interaction", async () => {
    const mounted = await mount();
    try {
        // The checkbox domain includes the baseline.
        for (const count of [51, 61, 101, 1001]) {
            await mounted.render({ category: fixture("w3", Array.from({ length: count - 1 }, (_, i) => i + 1), "checkbox-group") });
            const ticks = [...brush(mounted, "w3").querySelectorAll("g > g > text")].map(t => Number(t.textContent));
            assert.equal(ticks[0], 0);
            assert.equal(ticks.at(-1), count);
            assert.ok(ticks.slice(1).every((tick, i) => (tick - ticks[i]) * 400 / count >= 24));
        }
    } finally { await mounted.close(); }
});
