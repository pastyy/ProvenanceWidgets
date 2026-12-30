import { binIndex, binThresholds } from "./thresholds.js";

// Project the log once per widget. Samples extend the clock but never add selections.
export function selectionHistory(records, mode, config, include = () => true) {
    if (!config) return null;
    const timed = mode === "time";
    const events = records.filter(r => r.kind === "interaction");
    const origin = timed ? Date.parse(records[0]?.timestamp) : 0;
    const position = (r, i) => timed ? (Date.parse(r.timestamp) - origin) / 1000 : i;
    const end = events.length ? position(records.at(-1), events.length) : 0;
    const cuts = config.algorithm ? binThresholds(config, 0, end, () => events.map(position)) : null;
    if (config.algorithm && !cuts && end > 0) return null;
    const rows = new Map(), gaps = [];
    let section = 0;
    events.forEach((record, i) => {
        const selection = Array.isArray(record.value) ? record.value : [record.value];
        const start = position(record, i);
        const stop = events[i + 1] ? position(events[i + 1], i + 1) : end;
        // One interaction can occupy several rows but always restores the same selection.
        const item = { start, stop, index: i + 1, section, selection };
        if (cuts) item.bin = binIndex(cuts, start);
        if (selection[0] == null) {
            if (include(record, i + 1)) gaps.push(item);
            section += 1;
        } else if (include(record, i + 1)) {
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
