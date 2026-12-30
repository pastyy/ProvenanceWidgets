import { smoothTime } from "./adapters/sliderTime.js";
import { timeMethods } from "./sliderTime.js";

// Keep interaction order for marks. The label order is independent of event order.
export function textHistory(entries, { newestFirst = false, timeline, include } = {}) {
    // Compute recency on the original submissions, before filtering or binning.
    const lastIndex = Math.max(1, entries.length - 1);
    const indices = [];
    const visible = include ? entries.filter((record, i) => {
        if (!include(record, i + 1)) return false;
        indices.push(i);
        return true;
    }) : entries;
    const values = visible.map(record => record.value);
    const labels = [...new Set(values)];
    if (newestFirst) labels.reverse();
    const history = { values, labels, recency: i => (indices[i] ?? i) / lastIndex };
    if (!timeline?.length || !visible.length) return history;

    // Use the full clock even when a linked selection hides some rows.
    const first = Date.parse(timeline[0].timestamp);
    const duration = Date.parse(timeline.at(-1).timestamp) - first;
    if (!(duration > 0)) return history;
    const positions = visible.map(record => (Date.parse(record.timestamp) - first) / duration);
    positions.push(1);
    return { ...history, positions, seconds: duration / 1000 };
}

export function textTracks({ values, labels, positions, recency }, width) {
    const rows = new Map(labels.map(value => [value, []]));
    const px = width / (values.length || 1);
    values.forEach((value, i) => {
        rows.get(value).push({
            first: i + 1,
            x: positions ? Math.min(Math.max(0, width - 1), positions[i] * width) : i * px,
            width: positions ? Math.max(1, (positions[i + 1] - positions[i]) * width) : px,
            recency: recency(i),
        });
    });
    return rows;
}

// Fit the displayed row positions, never the strings or the stored records.
export function textTrajectory({ labels, values, positions, seconds }, width, method) {
    if (!width || !values.length) return { points: [], line: [] };
    const rows = new Map(labels.map((value, i) => [value, i + 0.5]));
    const points = values.map((value, i) => [
        (positions?.[i] ?? (i + 0.5) / values.length) * width, rows.get(value),
    ]);
    if (!method || labels.length < 2) return { points, line: points };

    // Use the same sampling grid and method parameters as the slider timelines.
    // Only the line is fitted. Each dot stays on its submitted text row.
    const series = points.map(([, value], i) => ({
        position: positions ? positions[i] * seconds : i, value,
    }));
    const samples = smoothTime({
        series, method: method.options, smooth: timeMethods[method.type],
        min: 0.5, max: labels.length - 0.5,
    });
    const left = points[0][0], span = points.at(-1)[0] - left;
    const line = samples.length ? samples.map(({ offset, value }) => [left + offset * span, value]) : points;
    return { points, line };
}
