import { binIndex, binThresholds } from "./thresholds.js";

// Project the log once per widget. Samples extend the clock but never add selections.
export function selectionHistory(records, mode, config, include = () => true, { startTime, endTime, startCount = 0, range } = {}) {
    if (!config) return null;
    const timed = mode === "time";
    const events = records.filter(r => r.kind === "interaction");
    const origin = timed ? startTime ?? Date.parse(records[0]?.timestamp) : 0;
    const position = (r, i) => timed ? (Date.parse(r.timestamp) - origin) / 1000 : i;
    const fullEnd = !events.length ? 0 : timed && endTime != null
        ? (endTime - origin) / 1000
        : position(records.at(-1), events.length);
    const [low, high] = range ?? [0, fullEnd];
    const end = high - low;
    const items = events.flatMap((record, index) => {
        const start = position(record, index);
        const stop = index + 1 < events.length ? position(events[index + 1], index + 1) : fullEnd;
        if (range && (timed ? start < low || start > high : stop <= low || start >= high)) return [];
        return [{ record, index: index + 1, start: Math.max(low, start) - low, stop: Math.min(high, stop) - low }];
    });
    const cuts = config.algorithm ? binThresholds(config, 0, end, () => items.map(item => item.start)) : null;
    if (config.algorithm && !cuts && end > 0) return null;
    const rows = new Map(), gaps = [];
    let section = 0;
    items.forEach(({ record, index, start, stop }) => {
        const selection = Array.isArray(record.value) ? record.value : [record.value];
        // One interaction can occupy several rows but always restores the same selection.
        const included = include(record, startCount + index);
        const item = { start, stop, index, section, selection, included };
        if (cuts) item.bin = binIndex(cuts, start);
        if (selection[0] == null) {
            if (included) gaps.push(item);
            section += 1;
        } else {
            for (const value of selection) {
                if (!rows.has(value)) rows.set(value, []);
                rows.get(value).push(item);
            }
        }
    });
    return { rows, gaps, config, timed, end: end || 1 };
}

// A clear always separates sections. Within each section Auto cuts at the
// widest gap first, breaking ties near the middle. Never split a continuous run.
export function binSelectionRow({ rows, config, end }, value, width) {
    const items = rows.get(value) ?? [];
    const scale = width / end;
    const target = Math.min(44, width / 10);
    const bins = [];
    function split(a, b) {
        const first = items[a], last = items[b - 1];
        let cut = a, gap = 0, offset = Infinity;
        for (let i = a + 1; i < b; i++) {
            const size = items[i].start - items[i - 1].stop;
            const distance = Math.abs((items[i].start - first.start) - (last.stop - items[i - 1].stop));
            if (size > gap || (size === gap && size > 0 && distance < offset)) {
                gap = size;
                offset = distance;
                cut = i;
            }
        }
        if ((last.stop - first.start) * scale > target && gap * scale > target / 6) {
            split(a, cut);
            split(cut, b);
        } else bins.push(items.slice(a, b));
    }
    let start = 0;
    for (let i = 1; i <= items.length; i++) {
        const prev = items[i - 1], next = items[i];
        const gap = next && (next.start - prev.stop) * scale;
        // Gaps of at least 16 px are unconditional Auto cuts, even in a short span.
        if (!next || next.section !== prev.section || (config.algorithm
            ? next.bin !== prev.bin
            : config.auto
            ? gap >= 16
            : config.starts ? config.starts.has(next.index)
            : gap > config.gap || next.stop - items[start].start > config.span)) {
            if (config.auto) split(start, i);
            else bins.push(items.slice(start, i));
            start = i;
        }
    }
    return bins;
}

// Auto splits recursively, so the two manual limits alone cannot recreate every cut.
export function selectionBinSnapshot(bins, scale) {
    let span = 0, gap = 0;
    const starts = bins.map(items => {
        span = Math.max(span, items.at(-1).stop - items[0].start);
        for (let i = 1; i < items.length; i++) {
            gap = Math.max(gap, (items[i].start - items[i - 1].stop) * scale);
        }
        return items[0].index;
    });
    return { starts, span: Math.max(1, Math.ceil(span)), gap: Math.max(1, Math.ceil(gap)) };
}
