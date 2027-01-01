import SelectionNotice from "./SelectionNotice.js";
import { resolveScalability, isCompositeView, projectClippedZoomRange } from "../logic/scalability/composite.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { Tooltip } from "react-tooltip";
import TimeZoomBrush from "./TimeZoomBrush.js";
import ZoomedRangeAxis from "./ZoomRangeAxis.js";
import SelectionTimelineSmoothing from "./SelectionTimelineSmoothing.js";
import SuperTemporalBins from "./SuperTemporalBins.js";
import useElementSize from "../hooks/useElementSize.js";
import { useLinkedSelection, useLinkedSequence, useCrossFilterSource } from "../contexts/CrossFilterContext.js";
import { focusFromPoints, focusRecordKey, selectFocusPoints } from "../logic/crossFilter.js";
import { normalizeSelectionBrushRange as normRange } from "../logic/selectionTimeline.js";
import {
    superTimeBars,
    superZoomRange,
    superTimeZoom,
} from "../logic/scalability/strategies/zoomin/superProvenance.js";
import {
    resolveTemporalZoomActions as timeZoomActions,
    temporalTriggerMetric as timeZoomMetric,
    rebaseHistoricalZoomRange,
} from "../logic/scalability/index.js";
import {
    resolveSuperTemporalSmoothing,
    resolveSuperTemporalView,
} from "../logic/scalability/strategies/superProvenance.js";
import { clipBadgeText } from "../logic/scalability/strategies/clipping/notice.js";
import { superTemporalBinConfig } from "../logic/scalability/strategies/binning/config.js";
import { binSuperTemporalHistory } from "../logic/scalability/strategies/binning/superTemporal.js";

export default function SuperTemper({
    id, interactions, widgetIds, onRestore, scalability, temporalBrush = true,
    onClippingMessageChange,
}) {
    const sequence = useLinkedSequence();
    interactions = useMemo(() => {
        if (!sequence.length) return interactions;
        const order = new Map(sequence.map((record, index) => [record.key, index]));
        return [...interactions].sort((left, right) =>
            (order.get(focusRecordKey(sequence, id, left)) ?? Infinity) - (order.get(focusRecordKey(sequence, id, right)) ?? Infinity));
    }, [interactions, sequence, id]);
    const [measure, { width }] = useElementSize();
    scalability = resolveScalability(scalability, interactions.map(interaction => ({ ...interaction, kind: "interaction" })));
    const temporalView = resolveSuperTemporalView({ interactions, scalability, width });
    const visibleInteractions = temporalView.interactions;
    const clippingMessage = clipBadgeText([temporalView.clipping]);
    useEffect(() => {
        onClippingMessageChange?.(clippingMessage);
    }, [onClippingMessageChange, clippingMessage]);
    const { config, entries, enabled, visible } = superTimeZoom({
        interactions: visibleInteractions, scalability, temporalBrush,
    });
    const smoothing = resolveSuperTemporalSmoothing({
        interactions: visibleInteractions,
        sourceInteractions: interactions,
        widgetIds,
        scalability,
    });
    const [selection, setSelection] = useState(null);
    const previous = useRef(null);
    const key = JSON.stringify([id, temporalBrush, config]);
    const domain = [temporalView.clipping.startCount, temporalView.clipping.end];
    const focus = useCrossFilterSource(id, key, interactions);
    const binConfig = superTemporalBinConfig(scalability?.temporal_view);
    const linkedSelection = useLinkedSelection(binConfig || (isCompositeView(scalability) && config.enabled) ? focus.owner : undefined);
    useEffect(() => {
        if (linkedSelection) setSelection(null);
    }, [linkedSelection?.sourceId, linkedSelection?.owner]);
    const linked = selectFocusPoints(linkedSelection, visibleInteractions.map((record, index) => ({ record, position: index, end: index + 1 })), id);
    const fullLinked = selectFocusPoints(linkedSelection, interactions.map((record, index) => ({ record, position: index })), id);
    const selectionState = linked ? linked.state === "empty" && fullLinked.state === "selected" ? "outside" : linked.state : null;
    const metric = timeZoomMetric(entries, config.trigger.type);
    const reset = !previous.current || previous.current.key !== key ||
        interactions.length < previous.current.sourceCount;
    const range = linked ? linked.range?.map(position => position / Math.max(visibleInteractions.length, 1) * 100) ?? [0, 0]
        : visible && !reset && selection?.key === key
        ? temporalView.clipping.boundary > 0 || selection.domain?.[0] > 0
            ? projectClippedZoomRange(selection.value, selection.domain, domain)
            : rebaseHistoricalZoomRange(selection.value, selection.end, visibleInteractions.length)
        : [0, 100];
    const zoomed = range[0] > 0 || range[1] < 100;
    const localBars = !linked && zoomed ? superTimeBars(visibleInteractions, range) : null;
    const startPosition = temporalView.clipping.startCount;
    const binning = localBars
        ? binSuperTemporalHistory(localBars.map(bar => bar.interaction), binConfig, undefined, startPosition + (localBars[0]?.sequenceIndex ?? 0))
        : binSuperTemporalHistory(visibleInteractions, binConfig, linked && new Set(linked.points.map(({ position }) => position)), startPosition);
    const bars = binning || linked?.state === "empty" ? [] : localBars ?? superTimeBars(visibleInteractions, range);

    useEffect(() => {
        const prior = previous.current;
        const actions = timeZoomActions({
            entries,
            trigger: config.trigger,
            enabled: enabled && config.visibility !== "off",
            previousMetric: reset ? 0 : prior.metric,
            alreadyAutoZoomed: !reset && prior.autoZoomed,
            followLatest: !reset && interactions.length > prior.sourceCount,
        });
        if (reset) setSelection(null);
        if (actions.shouldAutoZoom) {
            setSelection({ key, value: superZoomRange(entries, config.trigger), end: visibleInteractions.length, domain });
        }
        previous.current = {
            key, metric, sourceCount: interactions.length,
            autoZoomed: actions.shouldAutoZoom || (!reset && prior.autoZoomed),
        };
    }, [key, metric, entries.length, visibleInteractions.length, interactions.length]);

    const changeRange = value => {
        const normalized = normRange(value);
        setSelection({ key, value: normalized[1] > normalized[0] ? normalized : [0, 100], end: visibleInteractions.length, domain });
        focus.publish(normalized[1] <= normalized[0] || (normalized[0] === 0 && normalized[1] === 100)
            ? null : focusFromPoints(superTimeBars(visibleInteractions, normalized).map((bar, position) => ({ record: bar.interaction, position })), [0, Infinity]));
    };

    return (
        <div ref={measure} data-provenance-super-temporal={id}>
            {(!visible || isCompositeView(scalability)) && <SelectionNotice id={id} state={selectionState}
                widget={enabled && !isCompositeView(scalability) ? "super-provenance" : undefined} />}
            {binning && <SuperTemporalBins history={binning} widgetIds={widgetIds} />}
            {!binning && visibleInteractions.length > 0 && (
                <div style={{ position: "relative", width: "100%", height: 40, marginBottom: 8 }}>
                    {bars.map(({ interaction, sequenceIndex, left, width }) => (
                        <div key={sequenceIndex}
                            data-provenance-super-interaction={sequenceIndex}
                            data-tooltip-id={id + "-interaction-tooltip"}
                            data-tooltip-content={`Widget: ${interaction.widgetId} | Time: ${interaction.time ? interaction.time.toLocaleString() : "N/A"} | Index: ${interaction.index ?? "N/A"}`}
                            style={{
                                position: "absolute", left: left + "%", width: width + "%",
                                height: "100%", boxSizing: "border-box",
                                backgroundColor: interaction.color, opacity: 0.6,
                                border: "1px solid rgba(0, 0, 0, 0.3)", cursor: "pointer",
                            }}
                            onClick={() => onRestore(interaction)}
                            onMouseEnter={event => event.currentTarget.style.opacity = 1}
                            onMouseLeave={event => event.currentTarget.style.opacity = 0.6}
                        />
                    ))}
                    <Tooltip id={id + "-interaction-tooltip"} opacity={1} />
                </div>
            )}
            {!binning && widgetIds.map((target, index) => (
                <div key={target} data-provenance-super-track={target} style={{
                    position: "relative", minHeight: 32,
                    borderBottom: index < widgetIds.length - 1 ? "1px solid #eee" : "none",
                }}>
                    <div style={{ padding: "0.5rem", position: "relative", zIndex: 3 }}>
                        <label style={{ fontSize: 14, fontWeight: 500, color: "#999" }}>{target}</label>
                    </div>
                    <div style={{ position: "absolute", inset: 0, zIndex: 2, pointerEvents: "none", overflow: "hidden" }}>
                        {smoothing.active && !linked ? (
                            <div data-provenance-super-smoothing={target} style={{
                                opacity: 0.6, position: "absolute", height: "100%",
                                left: `${-range[0] / (range[1] - range[0]) * 100}%`,
                                width: `${10000 / (range[1] - range[0])}%`,
                            }}>
                                <SelectionTimelineSmoothing
                                    bars={smoothing.tracks.get(target) ?? []}
                                    blurRadius={smoothing.blurRadius}
                                    height={32}
                                />
                            </div>
                        ) : bars.filter(({ interaction }) => interaction.widgetId === target)
                            .map(({ interaction, sequenceIndex, left, width }) => (
                                <div key={sequenceIndex} style={{
                                    position: "absolute", left: left + "%", width: width + "%",
                                    height: "100%", backgroundColor: interaction.color, opacity: 0.45,
                                }} />
                            ))}
                    </div>
                </div>
            ))}
            {visible && (
                <div data-provenance-zoom-footer={id}
                    style={{ position: "relative", height: 36, marginTop: 6 }}>
                    {zoomed && <ZoomedRangeAxis
                        domain={range.map(percent => visibleInteractions.length * percent / 100)}
                        pixelLength={width} integerTicks axisKind="interactions"
                        horizontalInset={0} rightInset={0} theme="light"
                        label="Selected interaction range"
                    />}
                </div>
            )}
            {visible && (
                <TimeZoomBrush
                    widget={isCompositeView(scalability) ? undefined : "super-provenance"}
                    id={id} label="SuperProvenance" mode="interaction"
                    domain={[0, visibleInteractions.length]} value={range} selectionState={selectionState}
                    onChange={changeRange}
                    onCommit={value => window.dispatchEvent(new CustomEvent("provenance-widgets", {
                        detail: { id, widget: "super-provenance", mode: "interaction",
                            interaction: "brush-end", data: { selection: value } },
                    }))}
                />
            )}
        </div>
    );
}
