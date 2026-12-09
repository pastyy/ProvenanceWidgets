const graphemes = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
const alphabet = new Intl.Collator();

export function textBlurPoints(records) {
    const points = [];
    const lengths = new Map();
    let origin;
    for (const { kind, value, timestamp } of records) {
        if (kind !== "interaction" || typeof value !== "string") continue;

        if (!lengths.has(value)) {
            lengths.set(value, Array.from(graphemes?.segment(value) ?? value).length);
        }
        const time = Date.parse(timestamp);
        origin ??= time;
        points.push({
            value,
            length: lengths.get(value),
            index: points.length + 1,
            seconds: (time - origin) / 1000,
        });
    }
    return points;
}

export function groupTextBlurByLength(points) {
    const groups = new Map();
    for (const { value, length } of points) {
        if (!groups.has(length)) groups.set(length, { count: 0, values: new Map() });
        const group = groups.get(length);
        group.count += 1;
        group.values.set(value, (group.values.get(value) ?? 0) + 1);
    }
    return [...groups].sort(([left], [right]) => left - right).map(([length, group]) => ({
        length,
        count: group.count,
        values: [...group.values].sort(([left], [right]) => alphabet.compare(left, right)),
    }));
}

export function binTextBlurTimeline(points, { mode, width }) {
    const usesTime = mode === "time";
    const bins = new Map();
    for (const point of points) {
        const position = usesTime ? point.seconds : point.index - 1;
        const start = Math.floor(position / width) * width;
        const key = `${start}:${point.length}`;
        const end = usesTime ? start + width : Math.min(start + width, points.length);
        bins.set(key, { key, start, end, latest: point });
    }
    return [...bins.values()];
}
