import { getTemporalTimeExtent } from "../../../sliderTemporal.js";
import { validBinOptions } from "./config.js";
import { binIndex, binThresholds } from "./thresholds.js";

export function binSliderTemporalHistory({ entries, view, mode, height, range = false }) {
    const options = view?.binning_options ?? {};
    if (view?.strategy !== "binning" || !validBinOptions(options)) return null;
    if (!entries.length) return [];

    const timed = mode === "time";
    const extent = timed ? getTemporalTimeExtent(entries) : null;
    if (timed && !extent) return null;
    const events = [];
    let count = 0;
    for (const [, [record]] of entries) {
        if (!record || (record.kind ?? (record.sequenceIndex === 0 ? "baseline" : "interaction")) !== "interaction") continue;
        const position = timed
            ? (new Date(record.time ?? record.select?.time).getTime() - extent[0]) / 1000
            : count++;
        const low = range ? record.value?.[0] : record.value ?? record.select?.index;
        const high = range ? record.value?.[1] : undefined;
        if (!Number.isFinite(low) || (range && (!Number.isFinite(high) || low > high))) continue;
        events.push({ position, low, high, record });
    }
    if (!events.length) return [];

    const end = timed ? (extent[1] - extent[0]) / 1000 : count;
    const cuts = end === 0 ? [] : binThresholds(options, 0, end, () => events.map(event => event.position));
    if (!cuts) return null;

    const plotSpan = Math.max(0, height - 16);
    const project = position => end > 0 ? 8 + position / end * plotSpan : height / 2;
    const bins = [0, ...cuts].map((lower, index) => {
        const upper = cuts[index] ?? end;
        return {
            lower, upper, top: project(lower), center: project((lower + upper) / 2),
            height: end > 0 ? (upper - lower) / end * plotSpan : 0,
            count: 0, low: 0, high: range ? 0 : undefined, radius: 0, latest: null, recency: 0,
        };
    });
    for (const [index, { position, low, high, record }] of events.entries()) {
        const bin = bins[binIndex(cuts, position)];
        bin.count++;
        bin.low += (low - bin.low) / bin.count;
        if (range) bin.high += (high - bin.high) / bin.count;
        bin.latest = record;
        bin.recency = events.length > 1 ? index / (events.length - 1) : 1;
    }

    const pixelsPerEvent = bins.reduce((scale, bin) => bin.count
        ? Math.min(scale, bin.height / bin.count) : scale, Infinity);
    for (const bin of bins) {
        if (bin.count) bin.radius = Math.min(bin.height, pixelsPerEvent * bin.count) / 2;
    }
    return bins;
}
