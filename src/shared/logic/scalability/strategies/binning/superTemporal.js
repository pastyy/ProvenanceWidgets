import { binIndex, binThresholds } from "./thresholds.js";

export function binSuperTemporalHistory(interactions, options, selectedPositions, startPosition = 0) {
    const end = interactions.length;
    if (!options) return null;
    if (end === 0) return [];

    const cuts = binThresholds(options, 0, end, () => interactions.map((_, index) => index));
    if (!cuts) return null;

    const bins = new Map();
    interactions.forEach((interaction, sequenceIndex) => {
        if (selectedPositions && !selectedPositions.has(sequenceIndex)) return;
        const index = binIndex(cuts, sequenceIndex);
        if (!bins.has(index)) {
            const lower = cuts[index - 1] ?? 0;
            const upper = cuts[index] ?? end;
            bins.set(index, {
                lower, upper, left: lower / end * 100, width: (upper - lower) / end * 100,
                entries: [], widgets: new Map(),
            });
        }
        const bin = bins.get(index);
        const entry = { interaction, sequenceIndex: startPosition + sequenceIndex };
        bin.entries.push(entry);
        const { widgetId } = interaction;
        if (!bin.widgets.has(widgetId)) bin.widgets.set(widgetId, []);
        bin.widgets.get(widgetId).push(entry);
    });
    return [...bins.values()];
}
