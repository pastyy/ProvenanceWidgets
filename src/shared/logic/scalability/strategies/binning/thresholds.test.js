import assert from "node:assert/strict";
import { test } from "node:test";
import { BinGuru } from "binguru";
import { binMethods } from "./config.js";
import { binThresholds } from "./thresholds.js";

const values = [0, 2, 4, 7, 12, 17, 22, 23, 24, 26, 27, 29, 31, 32, 34, 37, 44, 58, 62, 66, 75, 86, 94, 100];
const cuts = (algorithm, input, extra) => binThresholds({ algorithm, bin_count: 5, ...extra }, 0, 100, () => input);

test("every classification method in BinGuru is registered", () => {
    const nonAlgorithms = ["constructor", "getMostFrequentElement", "getFrequencyOfMostFrequentElement",
        "computeBinSizes", "computeDataBinAssignments", "isValid", "roundToPrecision", "visualize", "map"];
    const expected = Object.getOwnPropertyNames(BinGuru.prototype).filter(name => !nonAlgorithms.includes(name));
    assert.deepEqual(Object.values(binMethods).sort(), expected.sort());
});

test("new classifiers return their expected boundaries", () => {
    const expected = {
        exponential_interval: [2, 17, 29], box_plot: [21, 30, 59], standard_deviation: [24, 52],
        maximum_breaks: [58, 75, 86, 94], pretty_breaks: [20, 40, 60, 80], ck_means: [12, 29, 44, 75],
        head_tail_breaks: [38, 73], fisher_jenks: [12, 29, 44, 75], resiliency: [22, 31, 62, 86], unclassed: [],
    };
    for (const [algorithm, expectedCuts] of Object.entries(expected)) {
        assert.deepEqual(cuts(algorithm, values), expectedCuts, algorithm);
    }
    assert.deepEqual(cuts("unique", [100, 0, 20.25, 20.25]), [10.125, 60.125]);
    assert.deepEqual(cuts("manual_interval", [], { bin_breaks: [50, 1, 1, 0, -5, 100] }), [1, 50]);
});

test("all classifiers handle empty, sparse and repeated history", () => {
    for (const algorithm of Object.keys(binMethods)) {
        for (const observations of [[], [0], [0, 2], [20, 20, 20], [0, 2, 2, 100, Infinity, NaN]]) {
            const boundaries = cuts(algorithm, observations, { bin_count: 100, bin_breaks: [10] });
            assert.ok(Array.isArray(boundaries), algorithm);
            assert.ok(boundaries.every((cut, index) => cut > (boundaries[index - 1] ?? 0) && cut < 100), algorithm);
        }
    }
    assert.deepEqual(binThresholds({ algorithm: "fisher_jenks", bin_count: 10 }, -5, 10, () => [0, 2]), [0]);
    for (const invalid of [undefined, [1.5], [Infinity], new Array(1), new Array(10000).fill(1)]) {
        assert.equal(cuts("manual_interval", values, { bin_breaks: invalid }), null);
    }
});

test("exponential interval and Fisher-Jenks handle a large bin count", () => {
    const observations = Array.from({ length: 1000 }, (_, index) => index);
    for (const algorithm of ["exponential_interval", "fisher_jenks"]) {
        const boundaries = binThresholds({ algorithm, bin_count: 100 }, 0, 1000, () => observations);
        assert.ok(boundaries.length > 20, algorithm);
        assert.ok(boundaries.every((cut, index) => cut > (boundaries[index - 1] ?? 0) && cut < 1000), algorithm);
    }
});
