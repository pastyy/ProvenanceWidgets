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
