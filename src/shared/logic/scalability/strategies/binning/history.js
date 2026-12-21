// The last interaction in each group supplies its recency color.
export function binSliderHistory(interactions, { min, max, binWidth = 0 }) {
    const width = Number.isFinite(binWidth) && binWidth > 0 ? binWidth : 0;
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

/** Count each selected range once per bin with positive overlap.
 * Keep the last actual selection for keyboard and pointer restoration.
 * Return null to use the native range bars for disabled or oversized grids.
 */
export function binRangeHistory(records, { min, max, binWidth }) {
    if (!Number.isFinite(binWidth) || binWidth <= 0 || !(max > min)) return null;
    const size = Math.ceil((max - min) / binWidth);
    if (!Number.isFinite(size) || size > 10000) return null;

    // Snap near-integer quotients so 0.3 / 0.1 lands on the correct edge.
    const position = value => {
        const x = (value - min) / binWidth;
        const nearest = Math.round(x);
        return Math.abs(nearest - x) <= Number.EPSILON * Math.max(1, Math.abs(x)) * 4 ? nearest : x;
    };
    const bins = new Map();
    let index = 0;
    for (const { kind, value, timestamp } of records) {
        if (kind !== "interaction" || !Array.isArray(value) || value.length !== 2 ||
            !value.every(Number.isFinite)) continue;
        const low = Math.max(min, Math.min(...value));
        const high = Math.min(max, Math.max(...value));
        if (low >= high) continue;
        index++;
        const end = Math.min(size, Math.ceil(position(high)));
        for (let i = Math.floor(position(low)); i < end; i++) {
            const bin = bins.get(i) ?? {
                low: min + i * binWidth,
                high: Math.min(max, min + (i + 1) * binWidth),
                count: 0,
            };
            bin.count++;
            bin.index = index;
            bin.time = new Date(timestamp);
            bin.restoreRange = [low, high];
            bins.set(i, bin);
        }
    }
    return [...bins.values()].sort((a, b) => a.low - b.low);
}
