import { useLayoutEffect, useState } from "react";
import useElementSize from "../hooks/useElementSize.js";
import {
    getContrastColor,
    ROW_HORIZONTAL_PADDING,
    selectionTimelineBarStyle,
    selectionTimelineColor,
} from "../logic/barAppearance.js";
import { binSelectionRow, selectionBinSnapshot } from "../logic/scalability/index.js";
import { getTooltipAnchorProps } from "../logic/provenanceTooltip.js";

// The bar and its overlaid option label need the same intervals, even after expansion.
export function useSelectionBins(history, value, trackWidth) {
    const [expanded, setExpanded] = useState(null);
    const [labelRef, { width }] = useElementSize();
    const groups = history && binSelectionRow(history, value, trackWidth);
    useLayoutEffect(() => {
        if (history && history.config.report && trackWidth > 0) {
            history.config.report(value, selectionBinSnapshot(groups, trackWidth / history.end));
        }
    }, [history, value, trackWidth, groups]);
    if (!history) return null;
    const bins = groups.flatMap(group => {
        const items = group.filter(item => item.included);
        if (!items.length) return [];
        if (group[0].index === expanded) return items.map(item => ({ items: [item], first: item, last: item }));
        return [{ items, first: group[0], last: group.at(-1) }];
    });
    const latest = bins.at(-1);
    const last = latest?.items.at(-1);
    const latestFill = last && (history.colorFor?.(last) ?? selectionTimelineColor(last.start / history.end));
    const scale = trackWidth / history.end;
    const darkRange = getContrastColor(latestFill) === "white"
        ? { start: latest.first.start * scale, end: latest.last.stop * scale }
        : null;
    return { bins, latestFill, darkRange, setExpanded, labelRef, labelWidth: width, trackWidth, history };
}

export default function SelectionBins({ binning, value, tooltipId, widgetId, onRestore, historyColor, background = "#fff" }) {
    const { bins, latestFill, setExpanded, labelWidth, trackWidth, history } = binning;
    const { end, gaps, timed } = history;
    const percent = x => 100 * x / end + "%";
    const label = r => timed ? r.start + "–" + r.stop + "s" : "#" + r.index;
    const stop = e => e.stopPropagation();
    return (
        <div style={{ position: "relative", width: "100%", height: 24, background, overflow: "hidden" }}
            onMouseDown={stop} onClick={stop} onKeyDown={e => {
                if (e.key === "Escape") setExpanded(null);
                if (e.key === "Enter" || e.key === " ") e.stopPropagation();
            }}>
            {gaps.map(g => (
                <span key={g.index} data-provenance-gap={g.index}
                    {...getTooltipAnchorProps(tooltipId, "No selection · " + label(g), { focusable: false })}
                    style={{ position: "absolute", insetBlock: 0, left: percent(g.start), width: percent(g.stop - g.start),
                        background: "repeating-linear-gradient(135deg,#fff 0 4px,#dedede 4px 5.5px)" }} />
            ))}
            {bins.map(({ items, first, last }, index) => {
                const span = last.stop - first.start;
                const badge = "×" + items.length;
                const fill = history.colorFor?.(items.at(-1)) ?? (index === bins.length - 1 ? latestFill : historyColor);
                // Text bins retain the original recency scale. Limit stops to visible pixels.
                let background = fill;
                if (history.colorFor && items.length > 1) {
                    const steps = Math.min(items.length - 1, Math.max(1, Math.ceil(span * trackWidth / end)));
                    const colors = Array.from({ length: steps + 1 }, (_, i) =>
                        history.colorFor(items[Math.round(i * (items.length - 1) / steps)]));
                    background = `linear-gradient(to right, ${colors.join(", ")})`;
                }
                const range = items.length > 8 ? label(items[0]) + " … " + label(items.at(-1)) : items.map(label).join(", ");
                const detail = widgetId + " · " + value + " " + badge + "\n" + range;
                // Only the count needs to clear the label. Keep the entire time axis behind it.
                const overlap = Math.max(0, labelWidth + 2 * ROW_HORIZONTAL_PADDING - first.start * trackWidth / end);
                const available = span * trackWidth / end - overlap;
                const action = items.length > 1 ? "Expand" : onRestore ? "Restore" : null;
                const Mark = action ? "button" : "span";
                return (
                    <Mark type={action ? "button" : undefined} key={first.index} data-provenance-timeline-bar="true"
                        data-provenance-temporal-value={value} data-provenance-bin-count={items.length}
                        {...getTooltipAnchorProps(tooltipId, detail)}
                        aria-label={action ? action + " " + detail : detail}
                        onClick={items.length > 1 ? () => setExpanded(first.index)
                            : onRestore && (event => onRestore(value, items[0], event, { selection: items[0].selection }))}
                        style={{
                            ...selectionTimelineBarStyle(percent(first.start), percent(span), fill),
                            background,
                            appearance: "none", padding: 0, cursor: action ? "pointer" : "help",
                            ...(first.start === end && { left: "calc(100% - 1px)" }),
                            color: getContrastColor(history.colorFor?.(items[Math.floor(items.length / 2)]) ?? fill), font: "600 12px/1 sans-serif",
                        }}>
                        {available >= badge.length * 8 + 3 && <span style={{ marginLeft: overlap }}>{badge}</span>}
                        {items.length > 1 && span > 0 && <svg width="100%" height="2" viewBox={`0 0 ${span} 1`} preserveAspectRatio="none"
                            style={{ position: "absolute", left: 0, bottom: 0, pointerEvents: "none" }}>
                            <path stroke="currentColor" opacity="0.4" d={items.map(r => `M${r.start - first.start} .5h${r.stop - r.start}`).join("")} />
                        </svg>}
                    </Mark>
                );
            })}
        </div>
    );
}
