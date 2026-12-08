export const blurDefaults = {
    singleSliderAggregate: {
        strategy: "smoothing",
        smoothing_options: { blur: 5 },
    },
    checkboxGroupTemporal: {
        strategy: "smoothing",
        smoothing_options: { threshold: 3 },
    },
};

export function withDefaultScalabilityView(scalability, view, fallback) {
    return scalability?.[view] || !fallback
        ? scalability
        : { ...scalability, [view]: fallback };
}
