import { binningDefaults } from "./binningDefaults.js";
import { strategyConfig } from "../../composite.js";

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}

export const isBinning = view => view?.strategy === "binning";

const positiveInteger = value => Number.isSafeInteger(value) && value >= 1;
export const maxBins = 10000;
export const binMethods = {
    defined_interval: "definedInterval",
    equal_interval: "equalInterval",
    geometric_interval: "geometricInterval",
    exponential_interval: "exponentialBinSizes",
    quantile: "quantile",
    percentile: "percentile",
    box_plot: "boxPlot",
    standard_deviation: "standardDeviation",
    maximum_breaks: "maximumBreaks",
    pretty_breaks: "prettyBreaks",
    ck_means: "ckMeans",
    head_tail_breaks: "headTailBreaks",
    fisher_jenks: "fisherJenks",
    unclassed: "unclassed",
    unique: "unique",
    manual_interval: "manualInterval",
    resiliency: "resiliency",
};

export function validBinOptions(options) {
    const { algorithm, bin_count, bin_width, defined_bin_interval, bin_breaks } = options;
    return (algorithm === undefined || (typeof algorithm === "string" && Object.hasOwn(binMethods, algorithm))) &&
        (bin_count === undefined || (positiveInteger(bin_count) && bin_count <= 100)) &&
        [bin_width, defined_bin_interval].every(value => value === undefined || positiveInteger(value)) &&
        (algorithm !== "manual_interval" || (Array.isArray(bin_breaks) && bin_breaks.length < maxBins &&
            Array.from(bin_breaks).every(Number.isSafeInteger)));
}

export function selectionBinConfig(scalability) {
    const view = strategyConfig(scalability, "temporal_view", "binning");
    const options = view?.binning_options ?? {};
    return isBinning(view) && validBinOptions(options) ? options : null;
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
