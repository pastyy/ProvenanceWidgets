import { blurDefaults } from "./blurDefaults.js";

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}

export function resolveSliderAggregateBlur(scalability) {
    const view = scalability?.aggregate_view;
    if (view?.strategy !== "blur") return null;
    const blur = view.blur_options?.blur ?? blurDefaults.singleSliderAggregate?.blur_options?.blur;
    return Number.isFinite(blur) && blur >= 0 ? blur : 0;
}

export function resolveCheckboxTemporalBlur(scalability) {
    const view = scalability?.temporal_view;
    if (view?.strategy !== "blur") return null;
    const threshold = view.blur_options?.threshold ?? blurDefaults.checkboxGroupTemporal?.blur_options?.threshold;
    return Number.isFinite(threshold) && threshold >= 1 ? Math.floor(threshold) : 1;
}
