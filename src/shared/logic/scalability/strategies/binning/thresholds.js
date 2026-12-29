import { BinGuru } from "binguru";
import { binMethods, validBinOptions } from "./config.js";

// Interval algorithms span the widget axis. Distribution algorithms use observations.
export function binThresholds(options, min, max, getValues) {
    if (!options || !validBinOptions(options) || !(max > min)) return null;
    const { algorithm = "defined_interval", bin_count = 10, defined_bin_interval = options.bin_width ?? 5 } = options;
    const fixed = algorithm === "defined_interval";
    if (fixed && Math.ceil((max - min) / defined_bin_interval) > 10000) return null;
    const values = fixed || algorithm === "equal_interval" ? [min, max]
        : getValues().filter(value => Number.isFinite(value) && value >= min && value <= max);
    if (!values.length) return [];
    const guru = new BinGuru(values, bin_count, defined_bin_interval, 0);
    const result = guru[binMethods[algorithm]]();
    // BinGuru rounds the returned breaks after assigning records. Recount against the rounded cuts.
    return [...new Set(result.binBreaks.filter(value => Number.isSafeInteger(value) && value > min && value < max))];
}

// A value on a cut belongs to the next bin. A range ending there stops in the previous one.
export function binIndex(cuts, value, upperEndpoint = false) {
    let lo = 0, hi = cuts.length;
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (cuts[mid] < value || (!upperEndpoint && cuts[mid] === value)) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}
