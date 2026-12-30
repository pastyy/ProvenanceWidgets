const resolved = Symbol("resolvedComposite");
const warned = new Set();
const operators = {
    lt: (actual, expected) => actual < expected,
    lte: (actual, expected) => actual <= expected,
    gt: (actual, expected) => actual > expected,
    gte: (actual, expected) => actual >= expected,
    eq: (actual, expected) => actual === expected,
};
const optionNames = { clipping: "clipping_options", zoom_in: "zoom_in_options", smoothing: "smoothing_options", window: "window_options", binning: "binning_options" };
const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function scalabilityMetrics(records = []) {
    let interactions = 0;
    let first = Infinity;
    let last = -Infinity;
    for (const record of records) {
        if (record?.kind === "interaction") interactions += 1;
        const value = record?.timestamp ?? record?.time;
        if (value == null) continue;
        const stamp = new Date(value).getTime();
        if (Number.isFinite(stamp)) {
            first = Math.min(first, stamp);
            last = Math.max(last, stamp);
        }
    }
    return { interactions, time: Number.isFinite(first) ? (last - first) / 1000 : 0 };
}

export function matchesScalabilityCondition(condition, metrics) {
    if (!isObject(condition) || !Object.keys(condition).length) return false;
    return Object.entries(condition).every(([key, value]) => {
        if (key === "all") return Array.isArray(value) && value.length > 0 && value.every(item => matchesScalabilityCondition(item, metrics));
        if (key === "any") return Array.isArray(value) && value.length > 0 && value.some(item => matchesScalabilityCondition(item, metrics));
        if (!(key in metrics) || !isObject(value)) return false;
        return Object.entries(value).every(([op, expected]) => typeof expected === "number" && Number.isFinite(expected) && expected >= 0 && operators[op]?.(metrics[key], expected));
    });
}

const validCondition = (condition, ancestors = new Set()) => {
    if (!isObject(condition) || ancestors.has(condition) || !Object.keys(condition).length) return false;
    const next = new Set(ancestors).add(condition);
    return Object.entries(condition).every(([key, value]) => {
        if (key === "all" || key === "any") return Array.isArray(value) && value.length > 0 && value.every(child => validCondition(child, next));
        return ["interactions", "time"].includes(key) && isObject(value) && Object.entries(value).length > 0 && Object.entries(value).every(([operator, expected]) => Object.hasOwn(operators, operator) && typeof expected === "number" && Number.isFinite(expected) && expected >= 0);
    });
};

const validActions = (actions, view) => {
    if (!Array.isArray(actions)) return false;
    const allowed = view === "temporal_view" ? ["clipping", "zoom_in", "smoothing", "binning"] : ["clipping", "smoothing", "window", "binning"];
    const seen = new Set();
    return actions.every(action => {
        if (!isObject(action) || !allowed.includes(action.strategy) || seen.has(action.strategy)) return false;
        seen.add(action.strategy);
        return Object.keys(action).every(key => key === "strategy" || key === optionNames[action.strategy]) &&
            (action[optionNames[action.strategy]] === undefined || isObject(action[optionNames[action.strategy]]));
    }) && !(seen.has("binning") && seen.has("smoothing"));
};

function resolveView(viewConfig, view, metrics) {
    if (viewConfig?.strategy !== "composite") return viewConfig;
    if (viewConfig[resolved]) return viewConfig;
    const rules = viewConfig.rules === undefined ? [] : viewConfig.rules;
    const fallback = viewConfig.default === undefined ? [] : viewConfig.default;
    const valid = Array.isArray(rules) && validActions(fallback, view) && rules.every(rule => isObject(rule) && validCondition(rule.when) && validActions(rule.apply, view));
    if (!valid) {
        let signature;
        try { signature = JSON.stringify(viewConfig); } catch { signature = "unserializable"; }
        const key = `${view}:${signature}`;
        if (!warned.has(key)) {
            warned.add(key);
            console.warn(`Invalid composite scalability configuration for ${view}; disabling its strategies.`);
        }
        return { strategy: "composite", [resolved]: [] };
    }
    const selected = rules.find(rule => matchesScalabilityCondition(rule.when, metrics));
    return { strategy: "composite", [resolved]: selected?.apply ?? fallback };
}

export function resolveScalability(scalability, records = []) {
    if (!scalability) return scalability;
    if (!["temporal_view", "aggregate_view"].some(view => scalability[view]?.strategy === "composite" && !scalability[view][resolved])) return scalability;
    const metrics = scalabilityMetrics(records);
    return { ...scalability,
        temporal_view: resolveView(scalability.temporal_view, "temporal_view", metrics),
        aggregate_view: resolveView(scalability.aggregate_view, "aggregate_view", metrics),
    };
}

export function strategyConfig(scalability, view, strategy) {
    const config = scalability?.[view];
    if (config?.strategy !== "composite") return config;
    return config[resolved]?.find(action => action.strategy === strategy) ?? { strategy: "none" };
}

export const isCompositeView = (scalability, view = "temporal_view") => scalability?.[view]?.strategy === "composite";

export const hasStrategy = (scalability, view, strategy) => strategyConfig(scalability, view, strategy)?.strategy === strategy;

export function projectClippedZoomRange(range, previousDomain, domain) {
    if (!range || !previousDomain || previousDomain[1] <= previousDomain[0] || domain[1] <= domain[0]) return [0, 100];
    if (range[0] === 0 && range[1] === 100) return [0, 100];
    const values = range.map(percent => previousDomain[0] + percent / 100 * (previousDomain[1] - previousDomain[0]));
    const low = Math.max(domain[0], values[0]);
    const high = Math.min(domain[1], values[1]);
    return high > low ? [low, high].map(value => (value - domain[0]) / (domain[1] - domain[0]) * 100) : [0, 100];
}

export function projectTemporalSmoothing(samples, entries, visibleEntries, timeRange, mode) {
    if (samples.length < 2 || !visibleEntries.length) return [];
    const stamp = entry => new Date(entry?.[1]?.[0]?.time).getTime();
    const origin = mode === "time" ? stamp(entries[0]) : 0;
    const start = mode === "time" ? (timeRange?.[0] ?? stamp(visibleEntries[0])) - origin
        : entries.indexOf(visibleEntries[0]);
    const end = mode === "time" ? (timeRange?.[1] ?? stamp(visibleEntries.at(-1))) - origin
        : entries.indexOf(visibleEntries.at(-1));
    const low = mode === "time" ? start / 1000 : start;
    const high = mode === "time" ? end / 1000 : end;
    if (!(high > low)) return [];
    const interpolate = position => {
        const rightIndex = samples.findIndex(sample => sample.position >= position);
        if (rightIndex === 0) return { ...samples[0], position };
        if (rightIndex < 0) return { ...samples.at(-1), position };
        const left = samples[rightIndex - 1];
        const right = samples[rightIndex];
        const ratio = (position - left.position) / (right.position - left.position);
        return Object.fromEntries(Object.keys(left).map(key => [key,
            typeof left[key] === "number" ? left[key] + (right[key] - left[key]) * ratio : left[key]]));
    };
    return [interpolate(low), ...samples.filter(sample => sample.position > low && sample.position < high), interpolate(high)]
        .map(sample => ({ ...sample, offset: (sample.position - low) / (high - low) }));
}
