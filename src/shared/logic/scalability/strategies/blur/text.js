const graphemes = typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
const alphabet = new Intl.Collator();

export function groupTextBlurByLength(records, query = "") {
    const lengths = new Map();
    const groups = new Map();
    for (const { kind, value } of records) {
        if (kind !== "interaction" || typeof value !== "string") continue;
        if (query && !value.toLocaleLowerCase().includes(query)) continue;

        if (!lengths.has(value)) {
            lengths.set(value, Array.from(graphemes?.segment(value) ?? value).length);
        }
        const length = lengths.get(value);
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

export function layoutTextTemporalAppearances(entries, yPositions) {
    const counts = new Map();
    const overlaps = new Map();
    let max = 0;

    const marks = entries.map(([, [record]], index) => {
        let appearance = counts.get(record.value) ?? 0;
        if (record.kind === undefined || record.kind === "interaction") {
            appearance += 1;
            counts.set(record.value, appearance);
            max = Math.max(max, appearance);
        }
        const key = `${appearance}:${yPositions[index]}`;
        const overlap = overlaps.get(key) ?? { count: 0 };
        const rank = overlap.count;
        overlap.count += 1;
        overlaps.set(key, overlap);
        return { appearance, overlap, rank };
    });

    return {
        max: Math.max(1, max),
        marks: marks.map(({ appearance, overlap, rank }) => ({
            appearance,
            yOffset: overlap.count === 1 ? 0 : 8 * (rank / (overlap.count - 1) - 0.5),
        })),
    };
}
