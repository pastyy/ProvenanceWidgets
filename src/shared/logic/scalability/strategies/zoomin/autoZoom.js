const getRecordTime = record => {
    const value = record?.time ?? record?.select?.time;
    const timestamp = value instanceof Date
        ? value.getTime()
        : new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
};

export const timeZoomMetric = (entries, triggerType) => {
    if (!Array.isArray(entries)) return 0;
    if (triggerType !== "time") return entries.length;

    const timestamps = entries
        .map(([, records]) => getRecordTime(records?.[0]))
        .filter(value => value !== null);
    if (timestamps.length < 2) return 0;

    return (Math.max(...timestamps) - Math.min(...timestamps)) / 1000;
};

const entryTime = entry => getRecordTime(entry?.[1]?.[0]);

/** Shared zoom policy; renderers retain their own range algorithms. */
export const timeZoomActions = ({
    entries = [], trigger = {}, previousMetric = 0, enabled = true,
    alreadyAutoZoomed: autoZoomed = false, followLatest = false,
} = {}) => {
    const crossed = enabled && (trigger.on_enable === true || crossedZoom({ entries, trigger, previousMetric }));
    const shouldAutoZoom = enabled && entries.length > 1 && trigger.auto_zoom === true &&
        ((crossed && !autoZoomed) || (autoZoomed && followLatest));
    return { crossed, shouldAutoZoom };
};

/** Return the trailing interaction range covered by an auto-zoom trigger. */
export const timeZoomRange = (entries = [], trigger = {}) => {
    if (!Array.isArray(entries) || entries.length === 0) return null;

    const threshold = Number(trigger.threshold);
    if (!Number.isFinite(threshold) || threshold <= 0) {
        return [0, entries.length - 1];
    }

    if (trigger.type !== "time") {
        const count = Math.max(1, Math.floor(threshold));
        return [Math.max(0, entries.length - count), entries.length - 1];
    }

    const timestamps = entries.map(entryTime);
    const validTimestamps = timestamps.filter(value => value !== null);
    if (validTimestamps.length === 0) return [0, entries.length - 1];

    const latest = Math.max(...validTimestamps);
    const earliest = latest - (threshold * 1000);
    let start = timestamps.findIndex(value => value !== null && value >= earliest);
    if (start < 0) start = entries.length - 1;
    return [start, entries.length - 1];
};

/** Whether a temporal auto-zoom trigger was crossed by the latest entries. */
export const crossedZoom = ({
    previousEntries = [],
    previousMetric,
    entries = [],
    trigger = {},
} = {}) => {
    const threshold = Number(trigger.threshold);
    if (!Number.isFinite(threshold) || threshold <= 0) return false;

    const priorMetric = Number.isFinite(Number(previousMetric))
        ? Number(previousMetric)
        : timeZoomMetric(previousEntries, trigger.type);
    const currentMetric = timeZoomMetric(entries, trigger.type);
    return priorMetric < threshold && currentMetric >= threshold;
};

const isEventEntry = entry => {
    const record = entry?.[1]?.[0];
    if (record?.kind !== undefined) {
        return record.kind === "interaction";
    }

    // Legacy record histories identify the baseline with sequence 0.
    return Number(record?.sequenceIndex) > 0;
};

/** Records used by text and slider trigger policies (distinct from displayed rows). */
export const recZoomEntries = (
    entries = [],
    triggerType = "interaction"
) => triggerType === "time"
    ? entries
    : entries.filter(isEventEntry);

/** Map the shared trigger window back onto the complete record row list. */
export const recordZoomRange = (
    entries = [],
    trigger = {}
) => {
    const triggerEntries = recZoomEntries(
        entries,
        trigger.type
    );
    const triggerRange = timeZoomRange(triggerEntries, trigger);
    if (!triggerRange) return null;

    const firstEntry = triggerEntries[triggerRange[0]];
    const lastEntry = triggerEntries[triggerRange[1]];
    const start = entries.indexOf(firstEntry);
    const triggerEnd = entries.indexOf(lastEntry);
    if (start < 0 || triggerEnd < 0) return null;

    // Include later sampling rows so an interaction-triggered selection stays
    // anchored at the current end of a time-mode history.
    return [start, Math.max(triggerEnd, entries.length - 1)];
};
