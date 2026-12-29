import { binIndex, binThresholds } from "./thresholds.js";

// The last interaction in each group supplies its recency color.
export function binSliderHistory(interactions, { min, max, binWidth, options = { defined_bin_interval: binWidth } }) {
    const cuts = binThresholds(options, min, max, () => interactions.map(record => record.value));
    if (!cuts) return null;
    const bins = new Map();

    interactions.forEach(({ value }, index) => {
        if (!Number.isFinite(value) || value < min || value > max) return;

        const bin = binIndex(cuts, value);
        const lower = cuts[bin - 1] ?? min;
        const upper = cuts[bin] ?? max;
        const count = (bins.get(bin)?.count ?? 0) + 1;
        bins.set(bin, { lower, upper, count, latest: index, value });
    });

    return [...bins.values()].sort((left, right) => left.lower - right.lower);
}

/** Count each selected range once per bin with positive overlap.
 * Keep the last actual selection for keyboard and pointer restoration.
 * Return null to use the native range bars for disabled or oversized grids.
 */
export function binRangeHistory(records, { min, max, binWidth, options = { defined_bin_interval: binWidth } }) {
    // Range quantiles use the observed endpoints. Counting still uses positive overlap.
    const cuts = binThresholds(options, min, max, () => records.flatMap(({ kind, value }) =>
        kind === "interaction" && Array.isArray(value) && value.length === 2 &&
        value.every(Number.isFinite) && value[0] !== value[1] ? value : []));
    if (!cuts) return null;
    const bins = new Map();
    let index = 0;
    for (const { kind, value, timestamp } of records) {
        if (kind !== "interaction" || !Array.isArray(value) || value.length !== 2 ||
            !value.every(Number.isFinite)) continue;
        const low = Math.max(min, Math.min(...value));
        const high = Math.min(max, Math.max(...value));
        if (low >= high) continue;
        index++;
        const start = binIndex(cuts, low);
        const end = binIndex(cuts, high, true) + 1;
        for (let i = start; i < end; i++) {
            const bin = bins.get(i) ?? {
                low: cuts[i - 1] ?? min,
                high: cuts[i] ?? max,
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
