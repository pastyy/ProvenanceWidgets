import { resolveScalability, projectClippedZoomRange, isCompositeView } from "../logic/scalability/composite.js";
import { useEffect, useRef, useState } from "react";
import useSelTimeScale from "./selTimeScale.js";
import { useLinkedFocus, useLinkedFocusSource } from "../contexts/LinkedFocusContext.js";
import { categoricalFocusPoints, focusFromPercent, focusTimeExtent, projectFocus } from "../logic/linkedFocus.js";
import { getSelectionTimeDomain as selTimeDomain, normalizeSelectionBrushRange as normRange } from "../logic/selectionTimeline.js";
import {
    resolveTemporalZoomIn as timeZoomConfig, isTemporalZoomToolVisible as showTimeZoom, temporalTriggerMetric as timeZoomMetric,
    resolveTemporalZoomActions as timeZoomActions, timeZoomRange,
    rebaseHistoricalZoomRange,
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
    const linkedTimeRange = useLinkedFocus(id);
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
    const points = categoricalFocusPoints(displayRecords);
    const linkedBand = projectFocus({
        timeRange: linkedTimeRange, mode, points,
        timeDomain: selectionView.timeDomain ?? focusTimeExtent(records),
        domain: [0, selectionView.enabled ? Math.max(points.at(-1)?.position ?? 0, 1) : end],
    });
    const publishFocus = value => focus.publish(focusFromPercent({
        value, mode, timeDomain: selectionView.timeDomain ?? focusTimeExtent(records),
        points, end: selectionView.enabled ? Math.max(points.at(-1)?.position ?? 0, 1) : end,
    }));
    const range = visible && selection?.key === key
        ? period.boundary > 0 || selection.domain?.[0] > 0
            ? projectClippedZoomRange(selection.value, selection.domain, domain)
            : rebaseHistoricalZoomRange(selection.value, selection.end, end)
        : [0, 100];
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
        const prior = previous.current;
        const reset = !prior || prior.key !== key || sourceCount < prior.sourceCount;
        const actions = timeZoomActions({
            entries, trigger: config.trigger, enabled: enabled && config.visibility !== "off",
            previousMetric: reset ? 0 : prior.metric,
            alreadyAutoZoomed: !reset && prior.autoZoomed,
        });
        if (reset) {
            setSelection(null);
        }
        if (actions.shouldAutoZoom) setSelection({ key, value: autoRange(), end, domain });
        previous.current = { key, metric, sourceCount,
            autoZoomed: actions.shouldAutoZoom || (!reset && prior.autoZoomed) };
    }, [key, metric, sourceCount]);

    if (!config.enabled) return {
        ...selectionView,
        sliderProps: {
            ...selectionView.sliderProps, linkedBand,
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
        zoomedDomain: visible && range[1] > range[0] && (range[0] > 0 || range[1] < 100)
            ? range.map(percent => domain[0] + (domain[1] - domain[0]) * percent / 100)
            : null,
        zoomProps: {
            domain, value: range, linkedBand,
            onChange: value => {
                const normalized = normRange(value);
                setSelection({ key, value: normalized, end, domain });
                publishFocus(normalized);
            },
            onCommit: value => window.dispatchEvent(new CustomEvent("provenance-widgets", {
                detail: { id, widget, mode, interaction: "brush-end", data: { selection: value } },
            })),
        },
    };
}
