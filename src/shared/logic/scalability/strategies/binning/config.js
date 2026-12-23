import { binningDefaults } from "./binningDefaults.js";

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}

export const isBinning = view => view?.strategy === "binning";

export function selectionBinConfig(scalability, mode) {
    const view = scalability?.temporal_view;
    if (!isBinning(view)) return null;
    const { auto_binning, bin_width, gap_px = 24, on_auto_bins, bin_starts } = view.binning_options ?? {};
    const auto = auto_binning ?? (bin_width == null);
    const span = bin_width ?? (mode === "time" ? 170 : 17);
    if (!auto && !(Number.isFinite(span) && span > 0)) return null;
    return {
        auto, span, gap: Number.isFinite(gap_px) ? Math.max(0, gap_px) : 0,
        report: auto ? on_auto_bins : undefined,
        starts: !auto && bin_starts?.length ? new Set(bin_starts) : null,
    };
}

export function resolveSliderBinWidth(scalability) {
    const view = scalability?.aggregate_view;
    if (!isBinning(view)) return null;
    const width = view.binning_options?.bin_width ?? binningDefaults.singleSliderAggregate.binning_options.bin_width;
    return Number.isFinite(width) && width >= 0 ? width : 0;
}
