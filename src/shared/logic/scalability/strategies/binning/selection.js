import { binIndex, binThresholds, usesObservedPositions } from "./thresholds.js";

export function selectionHistory(records, mode, config, include = () => true, {
    startTime, endTime, startCount = 0, range, sourceCount,
} = {}) {
    if (!config) return null;
    const timed = mode === "time";
    const events = records.filter(record => record.kind === "interaction");
    const origin = startTime ?? Date.parse(records[0]?.timestamp);
    const position = (record, index) => timed ? (Date.parse(record.timestamp) - origin) / 1000 : index;
    const fullEnd = timed ? (events.length ? (endTime ?? Date.parse(records.at(-1).timestamp)) - origin : 0) / 1000 : events.length;
    const [low, high] = range ?? [0, fullEnd];
    const end = high - low;
    const rows = new Map();
    const offset = timed ? low : low + startCount;
    if (!Number.isFinite(end) || end < 0) return null;
    if (!events.length) return { rows, timed, offset, peak: 0 };

    const adaptive = usesObservedPositions(config.algorithm);
    const sharedCuts = end === 0 || adaptive ? [] : binThresholds(config, 0, end);
    if (!sharedCuts) return null;

    const samplesByValue = new Map();
    const recencySpan = Math.max(1, (sourceCount ?? events.length + startCount) - 1);
    events.forEach((record, index) => {
        const start = position(record, index);
        if (!Number.isFinite(start) || (timed ? start < low || start > high : start + 1 <= low || start >= high)) return;
        const values = new Set((Array.isArray(record.value) ? record.value : [record.value]).filter(value => value != null));
        if (!values.size) return;
        const sample = {
            start: Math.max(low, start) - low,
            end: (timed ? start : Math.min(high, start + 1)) - low,
            included: include(record, startCount + index + 1),
            recency: Math.min(1, (startCount + index) / recencySpan),
        };
        for (const value of values) {
            if (!samplesByValue.has(value)) samplesByValue.set(value, []);
            samplesByValue.get(value).push(sample);
        }
    });

    let peak = 0;
    for (const [value, samples] of samplesByValue) {
        const cuts = adaptive && end > 0 ? binThresholds(config, 0, end, () => samples.map(sample => sample.start)) : sharedCuts;
        if (!cuts) return null;
        let first = 0;
        let last = end;
        if (adaptive) {
            first = samples.reduce((earliest, sample) => Math.min(earliest, sample.start), end);
            last = samples.reduce((latest, sample) => Math.max(latest, sample.end), 0);
        }
        const row = new Map();
        rows.set(value, row);
        for (const { start, included, recency } of samples) {
            const bin = binIndex(cuts, start);
            const lower = Math.max(first, cuts[bin - 1] ?? 0);
            const upper = Math.min(last, cuts[bin] ?? end);
            if (!row.has(bin)) row.set(bin, { lower, upper, total: 0, count: 0, recency: 0 });
            const bucket = row.get(bin);
            peak = Math.max(peak, ++bucket.total);
            if (included) {
                bucket.count++;
                bucket.recency = recency;
            }
        }
    }
    return { rows, timed, offset, end, peak };
}
