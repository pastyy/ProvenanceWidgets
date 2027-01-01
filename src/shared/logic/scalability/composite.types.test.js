import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";

const source = `
import type {
    ScalabilityOptions, TemporalViewScalability, AggregateViewScalability,
    TemporalScalabilityAction, AggregateScalabilityAction, ScalabilityCondition,
} from "./src/index.js";
import type { ProvenanceElement } from "./src/web-components/public.js";
type Assert<TValue extends true> = TValue;
export type NoTemporalWindow = Assert<Extract<TemporalScalabilityAction, { strategy: "window" }> extends never ? true : false>;
export type NoAggregateZoom = Assert<Extract<AggregateScalabilityAction, { strategy: "zoom_in" }> extends never ? true : false>;
export type NoNestedComposite = Assert<Extract<TemporalScalabilityAction, { strategy: "composite" }> extends never ? true : false>;
export type NoNoneAction = Assert<Extract<AggregateScalabilityAction, { strategy: "none" }> extends never ? true : false>;
export type NoCallback = Assert<Extract<ScalabilityCondition, Function> extends never ? true : false>;
export const temporal: TemporalViewScalability = {
    strategy: "composite", rules: [{ when: { interactions: { lt: 300 }, any: [{ time: { gte: 10 } }] }, apply: [
        { strategy: "clipping", clipping_options: { trigger: { type: "interaction", threshold: 50 } } },
        { strategy: "zoom_in", zoom_in_options: { trigger: { auto_zoom: true } } },
        { strategy: "smoothing", smoothing_options: { method: { type: "gaussian", options: { sigma: 2 } } } },
    ] }], default: [{ strategy: "binning", binning_options: { defined_bin_interval: 5 } }],
};
export const aggregate: AggregateViewScalability = {
    strategy: "composite", default: [
        { strategy: "window", window_options: { window_size: 20 } },
        { strategy: "binning", binning_options: { algorithm: "quantile", bin_count: 5 } },
    ],
};
export const legacy: ScalabilityOptions = {
    temporal_view: { strategy: "zoom_in", zoom_in_options: {} },
    aggregate_view: { strategy: "clipping", clipping_options: { trigger: { threshold: 20 } } },
};
export const configuration: ScalabilityOptions = { temporal_view: temporal, aggregate_view: aggregate };
declare const element: ProvenanceElement<number>;
element.scalability = configuration;
`;

test("public React and Web Components composite type contracts", () => {
    const filename = ts.sys.resolvePath("composite-type-contract.ts");
    const options = {
        strict: true, noEmit: true, skipLibCheck: true, allowJs: true,
        target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext,
        moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX,
    };
    const host = ts.createCompilerHost(options);
    const originalGetSource = host.getSourceFile.bind(host);
    host.getSourceFile = (name, languageVersion, onError, shouldCreateNew) => ts.sys.resolvePath(name) === filename
        ? ts.createSourceFile(name, source, languageVersion)
        : originalGetSource(name, languageVersion, onError, shouldCreateNew);
    const program = ts.createProgram([filename], options, host);
    const diagnostics = ts.getPreEmitDiagnostics(program);
    assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: name => name, getCurrentDirectory: ts.sys.getCurrentDirectory, getNewLine: () => "\n",
    }));
});
