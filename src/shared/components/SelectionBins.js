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
    const bins = groups.flatMap(bin => bin[0].index === expanded ? bin.map(r => [r]) : [bin]);
    const latest = bins.at(-1);
    const last = latest?.at(-1);
    const latestFill = last && selectionTimelineColor(last.start / history.end);
    const scale = trackWidth / history.end;
    const darkRange = getContrastColor(latestFill) === "white"
        ? { start: latest[0].start * scale, end: last.stop * scale }
        : null;
    return { bins, latestFill, darkRange, setExpanded, labelRef, labelWidth: width, trackWidth, history };
}

export default function SelectionBins({ binning, value, tooltipId, widgetId, onRestore, historyColor }) {
    const { bins, latestFill, setExpanded, labelWidth, trackWidth, history } = binning;
    const { end, gaps, timed } = history;
    const percent = x => 100 * x / end + "%";
    const label = r => timed ? r.start + "–" + r.stop + "s" : "#" + r.index;
    const stop = e => e.stopPropagation();
    return (
        <div style={{ position: "relative", width: "100%", height: 24, background: "#fff", overflow: "hidden" }}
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
            {bins.map(items => {
                const first = items[0], last = items.at(-1);
                const span = last.stop - first.start;
                const badge = "×" + items.length;
                const fill = items === bins.at(-1) ? latestFill : historyColor;
                const range = items.length > 8 ? label(first) + " … " + label(last) : items.map(label).join(", ");
                const detail = widgetId + " · " + value + " " + badge + "\n" + range;
                // Only the count needs to clear the label. Keep the entire time axis behind it.
                const overlap = Math.max(0, labelWidth + 2 * ROW_HORIZONTAL_PADDING - first.start * trackWidth / end);
                const available = span * trackWidth / end - overlap;
                const action = items.length > 1 ? "Expand" : "Restore";
                return (
                    <button type="button" key={first.index} data-provenance-timeline-bar="true"
                        data-provenance-temporal-value={value} data-provenance-bin-count={items.length}
                        {...getTooltipAnchorProps(tooltipId, detail)}
                        aria-label={action + " " + detail}
                        onClick={() => items.length > 1 ? setExpanded(first.index) : onRestore(value)}
                        style={{
                            ...selectionTimelineBarStyle(percent(first.start), percent(span), fill),
                            appearance: "none", padding: 0, cursor: "pointer",
                            color: getContrastColor(fill), font: "600 12px/1 sans-serif",
                        }}>
                        {available >= badge.length * 8 + 3 && <span style={{ marginLeft: overlap }}>{badge}</span>}
                        {items.length > 1 && span > 0 && <svg width="100%" height="2" viewBox={`0 0 ${span} 1`} preserveAspectRatio="none"
                            style={{ position: "absolute", left: 0, bottom: 0, pointerEvents: "none" }}>
                            <path stroke="currentColor" opacity="0.4" d={items.map(r => `M${r.start - first.start} .5h${r.stop - r.start}`).join("")} />
                        </svg>}
                    </button>
                );
            })}
        </div>
    );
}
