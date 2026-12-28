import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { PROVENANCE_INSERT_EVENT } from "@provenance-widgets/core";
import { buildFocusSequence, focusRecordKey, focusTimestamp, interactionKey, resolveFocusSelection } from "../logic/linkedFocus.js";

const noop = () => {};
const emptyRegistrations = new Map();
const LinkedFocusContext = createContext({ enabled: false, focus: null, selection: null, sequence: [], publish: noop, clear: noop });

export function LinkedFocusProvider({ enabled = false, filter = true, registrations = emptyRegistrations, children }) {
    const [focus, setFocus] = useState(null);
    const [revision, setRevision] = useState(0);
    const liveOrder = useRef(new Map());
    const insertionCount = useRef(0);
    const sequence = useMemo(() => enabled && filter ? buildFocusSequence(registrations, liveOrder.current) : [], [enabled, filter, registrations, revision]);
    const sequenceRef = useRef(sequence);
    sequenceRef.current = sequence;
    useEffect(() => { setFocus(null); }, [enabled, filter]);
    useEffect(() => {
        if (!enabled || !filter) return undefined;
        const cleanups = [];
        for (const [widgetId, registration] of registrations) {
            let ordinal = sequence.filter(record => record.widgetId === widgetId).length;
            const insert = event => {
                if (event.detail?.kind !== undefined && event.detail.kind !== "interaction") return;
                ordinal += 1;
                liveOrder.current.set(interactionKey(widgetId, ordinal), insertionCount.current++);
                setRevision(value => value + 1);
            };
            registration.provenance?.addEventListener?.(PROVENANCE_INSERT_EVENT, insert);
            cleanups.push(() => registration.provenance?.removeEventListener?.(PROVENANCE_INSERT_EVENT, insert));
        }
        return () => cleanups.forEach(cleanup => cleanup());
    }, [enabled, filter, registrations]);
    const clear = useCallback((sourceId, owner) => {
        setFocus(current => current?.sourceId === sourceId && current?.owner === owner ? null : current);
    }, []);
    const publish = useCallback((sourceId, owner, input) => {
        if (!enabled) return;
        if (!input) {
            setFocus(null);
            return;
        }
        const currentSequence = sequenceRef.current;
        let next;
        if (filter && input.mode === "interaction") {
            const keys = new Set(input.records.map(record => focusRecordKey(currentSequence, sourceId, record)));
            const matches = currentSequence.filter(record => keys.has(record.key));
            next = { mode: "interaction", startKey: matches[0]?.key, endKey: matches.at(-1)?.key };
        } else {
            const timeRange = input.timeRange ?? input;
            if (!Array.isArray(timeRange) || timeRange.length !== 2 || !timeRange.every(Number.isFinite) || timeRange[1] < timeRange[0]) {
                clear(sourceId, owner);
                return;
            }
            next = { mode: "time", timeRange };
        }
        setFocus(current => {
            const candidate = { ...next, sourceId, owner };
            return JSON.stringify(current) === JSON.stringify(candidate) ? current : candidate;
        });
    }, [enabled, filter, clear]);
    const selection = useMemo(() => enabled ? resolveFocusSelection(focus, sequence) : null, [enabled, focus, sequence]);
    const value = useMemo(() => ({ enabled, focus: selection, selection: filter ? selection : null, sequence, publish, clear }), [enabled, filter, selection, sequence, publish, clear]);
    return <LinkedFocusContext.Provider value={value}>{children}</LinkedFocusContext.Provider>;
}

export const useLinkedFocus = id => {
    const { focus } = useContext(LinkedFocusContext);
    return focus?.sourceId !== id ? focus?.timeRange ?? null : null;
};

export const useLinkedSelection = () => useContext(LinkedFocusContext).selection;
export const useLinkedSequence = () => useContext(LinkedFocusContext).sequence;
export const useLinkedFocusEnabled = () => useContext(LinkedFocusContext).enabled;

export function useLinkedFocusSource(id, resetKey, records = []) {
    const { enabled, publish, clear } = useContext(LinkedFocusContext);
    const owner = useId();
    const previous = useRef(null);
    const history = enabled ? records.filter(record => record.kind !== "sample")
        .map(record => JSON.stringify([focusTimestamp(record), record.kind, record.value])) : [];
    useEffect(() => {
        const prior = previous.current;
        if (prior && (prior.resetKey !== resetKey || prior.history.length > history.length ||
            prior.history.some((record, index) => record !== history[index]))) clear(id, owner);
        previous.current = { resetKey, history };
    });
    useEffect(() => () => clear(id, owner), [id, owner, clear]);
    return useMemo(() => ({
        publish: input => publish(id, owner, input),
        clear: () => clear(id, owner),
    }), [id, owner, publish, clear]);
}
