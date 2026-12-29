// Keep interaction order for marks. Only the plain view puts new labels first.
export function textHistory(records, { newestFirst = false, timeline } = {}) {
    const entries = records.filter(record => record.kind === "interaction" && typeof record.value === "string");
    const values = entries.map(record => record.value);
    const labels = [...new Set(values)];
    if (newestFirst) labels.reverse();
    if (!timeline?.length || !entries.length) return { values, labels };

    // Use the full clock even when a linked selection hides some rows.
    const first = Date.parse(timeline[0].timestamp);
    const duration = Date.parse(timeline.at(-1).timestamp) - first;
    if (!(duration > 0)) return { values, labels };
    const positions = entries.map(record => (Date.parse(record.timestamp) - first) / duration);
    positions.push(1);
    return { values, labels, positions };
}

// The shared brush reports percentages. Use half-open, whole-interaction bounds.
export function textRange([left, right], count) {
    if (count < 2 || right <= left) return [0, count];
    const start = Math.min(count - 2, Math.floor(left * count / 100));
    return [start, Math.max(start + 2, Math.ceil(right * count / 100))];
}

export function textTracks({ values, labels, positions }, width, mode, [start, end]) {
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
                x: positions ? Math.min(Math.max(0, width - 1), positions[i] * width) : (i - start) * px,
                width: positions ? Math.max(1, (positions[stop] - positions[i]) * width) : (stop - i) * px,
                intensity: heat
                    ? 0.12 + 0.88 * Math.min(1, (share / 0.75) ** 0.62)
                    : 0.3 + 0.7 * i / Math.max(1, values.length - 1),
            });
        }
    }
    return { type, rows, px, span };
}
