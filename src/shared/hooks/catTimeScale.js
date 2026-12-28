import { resolveScalability, projectClippedZoomRange, isCompositeView } from "../logic/scalability/composite.js";
import { useEffect, useRef, useState } from "react";
import useSelTimeScale from "./selTimeScale.js";
import { useLinkedSelection, useLinkedFocus, useLinkedFocusSource } from "../contexts/LinkedFocusContext.js";
import { categoricalFocusPoints, focusFromPercent, focusMatches, focusTimeExtent, projectFocus, selectFocusPoints } from "../logic/linkedFocus.js";
import { getSelectionTimeDomain as selTimeDomain, normalizeSelectionBrushRange as normRange } from "../logic/selectionTimeline.js";
import {
    resolveTemporalZoomIn as timeZoomConfig, isTemporalZoomToolVisible as showTimeZoom, temporalTriggerMetric as timeZoomMetric,
    resolveTemporalZoomActions as timeZoomActions, timeZoomRange,
    rebaseHistoricalZoomRange,
    selectionBinConfig, selectionHistory,
} from "../logic/scalability/index.js";

/** Categorical widgets share checkbox zoom controls without axis compression. */
export default function useCatTimeScale(options) {
    const resolvedScalability = resolveScalability(options.scalability, options.records);
    options = { ...options, scalability: resolvedScalability };
    const selectionView = useSelTimeScale(options);
    const { id, records, mode, scalability, provenance, temporalBrush, widget = "checkbox-group" } = options;
    const config = timeZoomConfig(scalability);
    const enabled = config.enabled && config.modes.includes("interactions") && temporalBrush;
    const period = selectionView.period;
    const retainedRecords = period.boundary > 0 ? records.slice(period.cutoff + 1) : records;
    const zoomRecords = retainedRecords.filter(record => config.trigger.type === "time" || record.kind === "interaction");
    const entries = zoomRecords.map((record, index) => [index, [{ time: record.timestamp }]]);
    const metric = timeZoomMetric(entries, config.trigger.type);
    const key = JSON.stringify([id, mode, temporalBrush, config]);
    const sourceCount = records.filter(record => record.kind === "interaction").length;
    const focus = useLinkedFocusSource(id, JSON.stringify([mode, temporalBrush, scalability]), records);
    const linkedSelection = useLinkedSelection();
    const [selection, setSelection] = useState(null);
    const previous = useRef(null);
    const timeDomain = selTimeDomain(records);
    // Checkbox supplies maxIndex = domainMax + 1 to its temporal bars.
    const start = period.boundary > 0 ? period.start : 0;
    const end = mode === "time" ? (timeDomain[1] - timeDomain[0]) / 1000
        : Math.max(provenance?.domain?.get("index")?.[1] ?? 0, 1);
    const domain = [start, Math.max(start + 1e-9, end)];
    const visible = enabled && showTimeZoom({ entries, visibility: config.visibility, trigger: config.trigger });
    const displayRecords = selectionView.enabled
        ? selectionView.temporalProvenance.temporalData.map((record, index) => ({
            ...record, value: Array.from(record.value), kind: index === 0 ? "baseline" : "interaction",
        })) : records;
    let ordinal = 0;
    const fullPoints = categoricalFocusPoints(records).map(point => ({ ...point,
        record: { ...point.record, focusOrdinal: point.record.kind === "interaction" ? ++ordinal : 0 } }));
    const retainedPoints = fullPoints.slice(period.cutoff + 1).filter(point => point.record.kind === "interaction");
    const points = selectionView.enabled ? categoricalFocusPoints(displayRecords).map((point, index) => ({ ...point,
        record: { ...point.record, focusOrdinal: index === 0 ? 0 : retainedPoints[index - 1]?.record.focusOrdinal } })) : fullPoints;
    const linked = selectFocusPoints(linkedSelection, points, id);
    const fullLinked = selectFocusPoints(linkedSelection, fullPoints, id);
    const linkedTimeBand = useLinkedFocus(id);
    const linkedBand = !linkedSelection ? projectFocus({
        timeRange: linkedTimeBand, mode, points,
        timeDomain: selectionView.timeDomain ?? focusTimeExtent(records),
        domain: [0, selectionView.enabled ? Math.max(points.at(-1)?.position ?? 0, 1) : end],
    }) : null;
    const rangeEnd = selectionView.enabled ? Math.max(points.at(-1)?.position ?? 0, 1) : end;
    const linkedTimeRange = linkedSelection?.mode === "time" ? linkedSelection.timeRange
        : linked && focusTimeExtent(linked.points.map(point => point.record));
    const linkedRange = !linked ? null : !linked.range ? [-1, -1] : mode === "time"
        ? linkedTimeRange.map(time => Math.max(0, Math.min(100, (time - (selectionView.timeDomain ?? timeDomain)[0]) /
            ((selectionView.timeDomain ?? timeDomain)[1] - (selectionView.timeDomain ?? timeDomain)[0]) * 100)))
        : linked.range.map(position => position / rangeEnd * 100);
    const selectionState = linked ? linked.state === "empty" && fullLinked.state === "selected" ? "outside" : linked.state : null;
    const publishFocus = value => focus.publish(focusFromPercent({
        value, mode, timeDomain: selectionView.timeDomain ?? focusTimeExtent(records),
        points, end: selectionView.enabled ? Math.max(points.at(-1)?.position ?? 0, 1) : end,
    }));
    const range = linkedRange ?? (visible && selection?.key === key
        ? mode === "time" && selection.timeRange
            ? projectFocus({ timeRange: selection.timeRange, mode, timeDomain: selectionView.timeDomain ?? timeDomain }) ?? [-1, -1]
            : period.boundary > 0 || selection.domain?.[0] > 0
            ? projectClippedZoomRange(selection.value, selection.domain, domain)
            : rebaseHistoricalZoomRange(selection.value, selection.end, end)
        : [0, 100]);
    const autoRange = () => {
        const indexes = timeZoomRange(entries, config.trigger);
        if (!indexes) return [0, 100];
        const startTime = new Date(entries[indexes[0]][1][0].time).getTime();
        const nonSampleRecs = records.filter(record => record.kind !== "sample");
        const startIndex = nonSampleRecs.indexOf(zoomRecords[indexes[0]]);
        const start = mode === "time" ? (startTime - timeDomain[0]) / 1000
            : Math.max(0, startIndex - (isCompositeView(scalability) ? 1 : 0));
        return normRange([(start - domain[0]) / (domain[1] - domain[0]) * 100, 100]);
    };
    useEffect(() => {
        if (linkedSelection) setSelection(null);
    }, [linkedSelection?.sourceId, linkedSelection?.owner]);
    useEffect(() => {
        const prior = previous.current;
        const reset = !prior || prior.key !== key || sourceCount < prior.sourceCount;
        const actions = timeZoomActions({
            entries, trigger: config.trigger, enabled: enabled && config.visibility !== "off",
            previousMetric: reset ? 0 : prior.metric,
            alreadyAutoZoomed: !reset && prior.autoZoomed,
            followLatest: mode === "interaction" && !reset && sourceCount > prior.sourceCount,
        });
        if (reset) {
            setSelection(null);
        }
        if (actions.shouldAutoZoom && !selection?.timeRange) {
            const value = autoRange();
            setSelection({ key, value, end, domain, timeRange: mode === "time"
                ? focusFromPercent({ value, mode, timeDomain: selectionView.timeDomain ?? timeDomain }) : null });
        }
        previous.current = { key, metric, sourceCount,
            autoZoomed: actions.shouldAutoZoom || (!reset && prior.autoZoomed) };
    }, [key, metric, sourceCount]);

    if (!config.enabled) return {
        ...selectionView,
        binning: options.showTimeline && selectionHistory(records, mode, selectionBinConfig(scalability, mode),
            linkedSelection ? (record, ordinal) => focusMatches(linkedSelection, record, id, ordinal) : undefined),
        brushRange: linkedRange ?? selectionView.brushRange,
        sliderProps: {
            ...selectionView.sliderProps, linkedBand, selectionState,
            value: linkedRange?.[0] < 0 ? [0, 0] : linkedRange ?? selectionView.brushRange,
            onChange: event => {
                selectionView.sliderProps.onChange(event);
                publishFocus(normRange(event.value));
            },
            onSlideEnd: event => {
                selectionView.sliderProps.onSlideEnd(event);
                publishFocus(normRange(event.value ?? selectionView.brushRange));
            },
        },
    };
    return {
        ...selectionView,
        showTemporalAxis: visible,
        brushRange: range,
        zoomedDomain: visible && range[0] >= 0 && range[1] >= range[0] && (range[0] > 0 || range[1] < 100)
            ? range.map(percent => domain[0] + (domain[1] - domain[0]) * percent / 100)
            : null,
        zoomProps: {
            domain, value: range[0] < 0 ? [0, 0] : range, linkedBand, selectionState,
            onChange: value => {
                const normalized = normRange(value);
                setSelection({ key, value: normalized, end, domain, timeRange: mode === "time"
                    ? focusFromPercent({ value: normalized, mode, timeDomain: selectionView.timeDomain ?? timeDomain }) : null });
                publishFocus(normalized);
            },
            onCommit: value => window.dispatchEvent(new CustomEvent("provenance-widgets", {
                detail: { id, widget, mode, interaction: "brush-end", data: { selection: value } },
            })),
        },
    };
}
