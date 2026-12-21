import { binningDefaults } from "./binningDefaults.js";

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}

export const isBinning = view => view?.strategy === "binning";

export function resolveSliderBinWidth(scalability) {
    const view = scalability?.aggregate_view;
    if (!isBinning(view)) return null;
    const width = view.binning_options?.bin_width ?? binningDefaults.singleSliderAggregate.binning_options.bin_width;
    return Number.isFinite(width) && width >= 0 ? width : 0;
}
