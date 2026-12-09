// The last interaction in each group supplies its recency color.
export function binSliderHistory(interactions, { min, max, blur = 0 }) {
    const width = Number.isFinite(blur) && blur > 0 ? blur : 0;
    const lastBin = width ? Math.max(0, Math.ceil((max - min) / width) - 1) : 0;
    const bins = new Map();

    interactions.forEach(({ value }, index) => {
        if (!Number.isFinite(value) || value < min || value > max) return;

        const bin = width ? Math.min(lastBin, Math.floor((value - min) / width)) : value;
        const lower = width ? min + bin * width : value;
        const upper = width ? Math.min(max, min + (bin + 1) * width) : value;
        const count = (bins.get(bin)?.count ?? 0) + 1;
        bins.set(bin, { lower, upper, count, latest: index, value });
    });

    return [...bins.values()].sort((left, right) => left.lower - right.lower);
}

export function checkboxBlurRecords(interactions, isSelected, { width, mode, timeDomain }) {
    const usesTime = mode === "time";
    const [origin, end] = usesTime ? timeDomain : [0, interactions.length];
    if (end <= origin) return [];
    const size = Math.min(end - origin, usesTime ? width * 1000 : width);
    const lastBin = Math.max(0, Math.ceil((end - origin) / size) - 1);
    const bins = new Map();

    interactions.forEach(({ value, timestamp }, index) => {
        if (!Array.isArray(value)) return;
        const position = usesTime ? Date.parse(timestamp) : index;
        if (!Number.isFinite(position) || position < origin || position > end) return;

        const key = Math.min(lastBin, Math.floor((position - origin) / size));
        if (!bins.has(key)) bins.set(key, { indices: [], selectedCount: 0 });
        const bin = bins.get(key);
        bin.indices.push(index);
        if (value.some(isSelected)) bin.selectedCount += 1;
    });

    const boundary = position => usesTime ? { time: position } : { index: position + 1 };
    return Array.from(bins, ([key, bin]) => {
        const lower = origin + key * size;
        const upper = Math.min(end, origin + (key + 1) * size);
        return {
            select: boundary(lower),
            unselect: boundary(upper),
            blurBin: { lower, upper, ...bin },
        };
    });
}

export function checkboxBlurValue(interactions, { indices }, point, mode) {
    const index = indices.findLast(index =>
        (mode === "time" ? Date.parse(interactions[index].timestamp) : index) <= point
    ) ?? indices[0];
    return interactions[index].value;
}
