import { BinGuru } from "binguru";
import { binMethods, maxBins, validBinOptions } from "./config.js";

const consensusMethods = ["equalInterval", "quantile", "maximumBreaks", "ckMeans"];
const fisherSampleSize = 512;

class NumericBinGuru extends BinGuru {
    isValid(value) {
        return Number.isFinite(value);
    }
}

function sortedInteriorCuts(cuts, min, max) {
    return [...new Set(cuts.filter(value => Number.isSafeInteger(value) && value > min && value < max))]
        .sort((left, right) => left - right);
}

function sortedSample(values, size) {
    if (values.length <= size) return values;
    const sorted = values.slice().sort((left, right) => left - right);
    return Array.from({ length: size }, (_, index) => sorted[Math.round(index * (sorted.length - 1) / (size - 1))]);
}

function uniqueBreaks(values, max) {
    const sorted = [...new Set(values)].sort((left, right) => left - right);
    return sorted.slice(1).flatMap((right, index) => {
        const left = sorted[index];
        const middle = left / 2 + right / 2;
        const cut = middle > left ? middle : right;
        return cut < max ? [cut] : [];
    });
}

function exponentialBreaks(values, count) {
    if (count <= 1) return [];
    const sorted = values.slice().sort((left, right) => left - right);
    let low = 1, high = values.length;
    if (count < values.length) {
        for (let iteration = 0; iteration < 52; iteration++) {
            const ratio = (low + high) / 2;
            let cumulative = 1, size = 1;
            for (let bin = 1; bin < count && cumulative < values.length; bin++) {
                size *= ratio;
                cumulative += size;
            }
            if (cumulative < values.length) low = ratio;
            else high = ratio;
        }
    } else high = 1;
    const cuts = [];
    let cumulative = 0, size = 1;
    for (let bin = 1; bin < count; bin++) {
        cumulative += size;
        cuts.push(sorted[Math.floor(cumulative) - 1]);
        size *= high;
    }
    return cuts;
}

function fisherBreaks(guru) {
    try {
        return guru.fisherJenks().binBreaks;
    } catch (error) {
        if (!(error instanceof TypeError) || !error.message.includes("toFixed")) throw error;
        return guru.ckMeans().binBreaks;
    }
}

export function usesObservedPositions(algorithm = "defined_interval") {
    return !["defined_interval", "equal_interval", "manual_interval", "unclassed"].includes(algorithm);
}

// Interval algorithms span the widget axis. Distribution algorithms use observations.
export function binThresholds(options, min, max, getValues) {
    if (!options || !validBinOptions(options) || !(max > min)) return null;
    const { algorithm = "defined_interval", bin_count = 10, defined_bin_interval = options.bin_width ?? 5, bin_breaks } = options;
    const fixed = algorithm === "defined_interval";
    if (fixed && Math.ceil((max - min) / defined_bin_interval) > maxBins) return null;
    if (algorithm === "unclassed") return [];
    if (algorithm === "manual_interval") return sortedInteriorCuts(bin_breaks, min, max);

    let values = usesObservedPositions(algorithm)
        ? getValues().filter(value => Number.isFinite(value) && value >= min && value <= max)
        : [min, max];
    if (!values.length) return [];
    if (algorithm === "unique") return uniqueBreaks(values, max);
    if (algorithm === "exponential_interval") {
        const count = Math.min(bin_count, values.length);
        return sortedInteriorCuts(exponentialBreaks(values, count).map(value => Number(value.toFixed(0))), min, max);
    }

    let count = bin_count;
    if (algorithm === "fisher_jenks") values = sortedSample(values, fisherSampleSize);
    if (["ck_means", "maximum_breaks", "fisher_jenks", "resiliency"].includes(algorithm)) {
        count = Math.min(count, new Set(values).size);
        if (count <= 1) return [];
    }
    const guru = new NumericBinGuru(values, count, defined_bin_interval, 0);
    const cuts = algorithm === "resiliency" ? guru.resiliency(consensusMethods).binBreaks
        : algorithm === "fisher_jenks" ? fisherBreaks(guru)
        : guru[binMethods[algorithm]]().binBreaks;
    // BinGuru rounds the returned breaks after assigning records. Recount against the rounded cuts.
    return sortedInteriorCuts(cuts, min, max);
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
