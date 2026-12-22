// Keep row order and recency stable when zooming. Only committed inputs occupy X.
export function textHistory(records) {
    const values = records.filter(record => record.kind === "interaction" &&
        typeof record.value === "string").map(record => record.value);
    return { values, labels: [...new Set(values)] };
}

// The shared brush reports percentages. Use half-open, whole-interaction bounds.
export function textRange([left, right], count) {
    if (count < 2 || right <= left) return [0, count];
    const start = Math.min(count - 2, Math.floor(left * count / 100));
    return [start, Math.max(start + 2, Math.ceil(right * count / 100))];
}

export function textTracks({ values, labels }, width, mode, [start, end]) {
    const px = width / (end - start || 1);
    const type = mode === "auto" ? (px >= 18 ? "scatter" : px >= 1 ? "bar" : "heatmap") : mode;
    const heat = type === "heatmap";
    const span = heat ? Math.min(end - start, Math.max(2, Math.ceil(9 / px))) : 1;
    const rows = new Map(labels.map(value => [value, []]));
    for (let i = start; i < end; i += span) {
        const stop = Math.min(end, i + span);
        const counts = new Map();
        for (let j = i; j < stop; j++) {
            counts.set(values[j], (counts.get(values[j]) ?? 0) + 1);
        }
        for (const [value, count] of counts) {
            const share = count / (stop - i);
            rows.get(value).push({
                first: i + 1, last: stop, count,
                x: (i - start) * px, width: (stop - i) * px,
                intensity: heat
                    ? 0.12 + 0.88 * Math.min(1, (share / 0.75) ** 0.62)
                    : 0.3 + 0.7 * i / Math.max(1, values.length - 1),
            });
        }
    }
    return { type, rows, px, span };
}
