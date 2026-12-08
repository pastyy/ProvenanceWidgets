import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { focusTimestamp } from "../logic/linkedFocus.js";

const noop = () => {};
const LinkedFocusContext = createContext({ enabled: false, focus: null, publish: noop, clear: noop });

export function LinkedFocusProvider({ enabled = false, children }) {
    const [focus, setFocus] = useState(null);
    useEffect(() => { if (!enabled) setFocus(null); }, [enabled]);
    const clear = useCallback((sourceId, owner) => {
        setFocus(current => current?.sourceId === sourceId && current?.owner === owner ? null : current);
    }, []);
    const publish = useCallback((sourceId, owner, timeRange) => {
        if (!enabled) return;
        if (!timeRange || !timeRange.every(Number.isFinite) || timeRange[1] < timeRange[0]) {
            clear(sourceId, owner);
            return;
        }
        setFocus(current => current?.owner === owner && current?.sourceId === sourceId &&
            current.timeRange[0] === timeRange[0] && current.timeRange[1] === timeRange[1]
            ? current : { sourceId, owner, timeRange });
    }, [enabled, clear]);
    const value = useMemo(() => ({ enabled, focus: enabled ? focus : null, publish, clear }), [enabled, focus, publish, clear]);
    return <LinkedFocusContext.Provider value={value}>{children}</LinkedFocusContext.Provider>;
}

export const useLinkedFocus = id => {
    const { focus } = useContext(LinkedFocusContext);
    return focus?.sourceId !== id ? focus?.timeRange ?? null : null;
};

export const useLinkedFocusEnabled = () => useContext(LinkedFocusContext).enabled;

export function useLinkedFocusSource(id, resetKey, records = []) {
    const { enabled, publish, clear } = useContext(LinkedFocusContext);
    const owner = useId();
    const previous = useRef(null);
    const history = enabled ? records.map(record => JSON.stringify([focusTimestamp(record), record.kind, record.value])) : [];
    useEffect(() => {
        const prior = previous.current;
        if (prior && (prior.resetKey !== resetKey || prior.history.length > history.length ||
            prior.history.some((record, index) => record !== history[index]))) clear(id, owner);
        previous.current = { resetKey, history };
    });
    useEffect(() => () => clear(id, owner), [id, owner, clear]);
    return useMemo(() => ({
        publish: timeRange => publish(id, owner, timeRange),
        clear: () => clear(id, owner),
    }), [id, owner, publish, clear]);
}
