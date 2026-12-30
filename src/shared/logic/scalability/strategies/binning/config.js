import { binningDefaults } from "./binningDefaults.js";
import { strategyConfig } from "../../composite.js";

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}

export const isBinning = view => view?.strategy === "binning";

const positiveInteger = value => Number.isSafeInteger(value) && value >= 1;
export const binMethods = {
    defined_interval: "definedInterval",
    equal_interval: "equalInterval",
    geometric_interval: "geometricInterval",
    quantile: "quantile",
    percentile: "percentile",
};

export function validBinOptions(options) {
    const { algorithm, bin_count, bin_width, defined_bin_interval, gap_px, bin_starts } = options;
    return (algorithm === undefined || (typeof algorithm === "string" && Object.hasOwn(binMethods, algorithm))) &&
        (bin_count === undefined || (positiveInteger(bin_count) && bin_count <= 100)) &&
        [bin_width, defined_bin_interval, gap_px].every(value => value === undefined || positiveInteger(value)) &&
        (bin_starts === undefined || (Array.isArray(bin_starts) && bin_starts.every(positiveInteger)));
}

export function selectionBinConfig(scalability, mode) {
    const view = strategyConfig(scalability, "temporal_view", "binning");
    const options = view?.binning_options ?? {};
    if (!isBinning(view) || !validBinOptions(options)) return null;
    if (options.algorithm || options.defined_bin_interval !== undefined) {
        return { ...options, algorithm: options.algorithm ?? "defined_interval" };
    }
    // Keep the existing gap-based timeline when no algorithm is requested.
    const { auto_binning, bin_width, gap_px = 24, on_auto_bins, bin_starts } = options;
    const auto = auto_binning ?? (bin_width == null);
    return {
        auto, span: bin_width ?? (mode === "time" ? 170 : 17), gap: gap_px,
        report: auto ? on_auto_bins : undefined,
        starts: !auto && bin_starts?.length ? new Set(bin_starts) : null,
    };
}

export function sliderBinConfig(scalability) {
    const view = strategyConfig(scalability, "aggregate_view", "binning");
    const options = view?.binning_options ?? {};
    if (!isBinning(view) || !validBinOptions(options)) return null;
    if (options.algorithm || options.defined_bin_interval !== undefined || options.bin_width !== undefined) {
        return { options };
    }
    return { options: binningDefaults.singleSliderAggregate.binning_options };
}

export function superTemporalBinConfig(view) {
    view = strategyConfig({ temporal_view: view }, "temporal_view", "binning");
    const options = view?.binning_options ?? {};
    return isBinning(view) && validBinOptions(options) ? options : null;
}
