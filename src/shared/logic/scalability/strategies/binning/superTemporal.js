import { binIndex, binThresholds } from "./thresholds.js";

export function binSuperTemporalHistory(interactions, options, selectedPositions, startPosition = 0) {
    const end = interactions.length;
    if (!options) return null;
    if (end === 0) return { bins: [], peak: 0 };

    const cuts = binThresholds(options, 0, end, () => interactions.map((_, index) => index));
    if (!cuts) return null;

    const bins = new Map(), colors = new Map();
    let peak = 0;
    interactions.forEach((interaction, sequenceIndex) => {
        const index = binIndex(cuts, sequenceIndex);
        if (!bins.has(index)) {
            const lower = cuts[index - 1] ?? 0;
            const upper = cuts[index] ?? end;
            bins.set(index, {
                lower: startPosition + lower, upper: startPosition + upper,
                left: lower / end * 100, width: (upper - lower) / end * 100,
                total: 0, count: 0, widgets: new Map(),
            });
        }
        const bin = bins.get(index);
        peak = Math.max(peak, ++bin.total);
        const { widgetId, color } = interaction;
        if (color && !colors.has(widgetId)) colors.set(widgetId, color);
        if (selectedPositions && !selectedPositions.has(sequenceIndex)) return;
        bin.count++;
        bin.widgets.set(widgetId, (bin.widgets.get(widgetId) ?? 0) + 1);
    });
    return { bins: [...bins.values()].filter(bin => bin.count > 0), peak, colors };
}
