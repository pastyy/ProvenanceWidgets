export const focusTimestamp = record => {
    const value = record?.timestamp ?? record?.time ?? record?.select?.time;
    if (value === null || value === undefined) return null;
    const timestamp = value instanceof Date ? value.getTime() : new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : null;
};

export const isFocusInteraction = record => record?.kind === "interaction" ||
    (record?.kind === undefined && record?.sequenceIndex !== 0);

export const focusTimeExtent = records => {
    const timestamps = records.map(focusTimestamp).filter(time => time !== null);
    return timestamps.length ? [Math.min(...timestamps), Math.max(...timestamps)] : null;
};

export const focusFromPoints = (points, range) => {
    if (!range || range[1] < range[0]) return null;
    const records = points.filter(point => isFocusInteraction(point.record) &&
        point.position >= range[0] && point.position <= range[1]).map(point => point.record);
    return { mode: "interaction", records, timeRange: focusTimeExtent(records) };
};

export const categoricalFocusPoints = records => {
    let index = 0;
    let before = new Set();
    return records.map(record => {
        const after = new Set([].concat(record.value ?? []));
        if (before.size !== after.size || [...before].some(value => !after.has(value))) index += 1;
        before = after;
        return { record, position: index - 1 };
    });
};

export const focusFromPercent = ({ value, mode, timeDomain, points, end }) => {
    if (!value || value[1] < value[0] || (value[0] === 0 && value[1] === 100)) return null;
    if (mode === "time") {
        if (!timeDomain || !(timeDomain[1] > timeDomain[0])) return null;
        return value.map(percent => timeDomain[0] + percent / 100 * (timeDomain[1] - timeDomain[0]));
    }
    return focusFromPoints(points, value.map(percent => percent / 100 * end));
};

export const projectTimeRange = ({ timeRange, timeDomain }) => {
    if (!timeRange || !timeDomain || !(timeDomain[1] > timeDomain[0])) return null;
    const [start, end] = timeDomain;
    if (timeRange[1] < start || timeRange[0] > end) return null;
    return timeRange.map(value => Math.max(0, Math.min(100, (value - start) / (end - start) * 100)));
};

export const interactionKey = (widgetId, ordinal) => JSON.stringify([widgetId, ordinal]);

export const buildFocusSequence = (registrations, liveOrder = new Map()) => {
    const interactions = [];
    for (const [widgetId, registration] of registrations) {
        const serialized = registration.getProvenance?.();
        let records = serialized?.data;
        if (!records) {
            const strategy = registration.provenance;
            records = strategy?.temporalData?.map(record => ({ ...record, timestamp: record.time })) ??
                Array.from(strategy?.detailedData?.values?.() ?? []).flatMap(record =>
                    Array.isArray(record) ? record.flatMap(item => [item.select, item.unselect].filter(Boolean)) : [record]);
        }
        let ordinal = 0;
        const seen = new Set();
        for (const [recordIndex, record] of (records ?? []).entries()) {
            if (!isFocusInteraction(record)) continue;
            if (record.index !== undefined) {
                if (seen.has(record.index)) continue;
                seen.add(record.index);
            }
            ordinal += 1;
            const key = interactionKey(widgetId, ordinal);
            interactions.push({ widgetId, ordinal, key, record, recordIndex: record.index ?? recordIndex + 1,
                timestamp: focusTimestamp(record), order: interactions.length,
                liveOrder: liveOrder.get(key) });
        }
    }
    return interactions.sort((left, right) => (left.timestamp ?? 0) - (right.timestamp ?? 0) ||
        (left.liveOrder !== undefined || right.liveOrder !== undefined
            ? (left.liveOrder ?? -1) - (right.liveOrder ?? -1) : left.order - right.order));
};

export const resolveFocusSelection = (focus, sequence) => {
    if (!focus) return null;
    if (focus.mode === "time") return focus;
    const start = sequence.findIndex(record => record.key === focus.startKey);
    const end = sequence.findIndex(record => record.key === focus.endKey);
    const matches = start >= 0 && end >= start ? sequence.slice(start, end + 1) : [];
    return { ...focus, sequence, keys: new Set(matches.map(record => record.key)), timeRange: focusTimeExtent(matches.map(record => record.record)) };
};

export const focusRecordKey = (sequence, widgetId, record, ordinal) => {
    widgetId = record.widgetId ?? widgetId;
    ordinal = ordinal ?? record.focusOrdinal ?? record.sequenceIndex;
    if (ordinal !== undefined) return interactionKey(widgetId, ordinal);
    const candidates = sequence.filter(item => item.widgetId === widgetId);
    return candidates.find(item => record.index !== undefined && item.recordIndex === record.index)?.key ??
        candidates.find(item => item.timestamp === focusTimestamp(record))?.key;
};

export const focusMatches = (selection, record, widgetId, ordinal) => {
    if (!selection) return false;
    if (selection.mode === "interaction") return isFocusInteraction(record) && selection.keys.has(focusRecordKey(selection.sequence, widgetId, record, ordinal));
    const time = focusTimestamp(record);
    return time !== null && time >= selection.timeRange[0] && time <= selection.timeRange[1];
};

export const selectFocusPoints = (selection, points, widgetId) => {
    if (!selection) return null;
    const matches = points.filter(({ record, ordinal }) => focusMatches(selection, record, widgetId,
        ordinal));
    return { state: matches.length ? "selected" : "empty", points: matches,
        range: matches.length ? [Math.min(...matches.map(point => point.position)),
            Math.max(...matches.map(point => point.end ?? point.position))] : null };
};
