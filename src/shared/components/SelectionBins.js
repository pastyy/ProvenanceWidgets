import { useState } from "react";
import { color, lab } from "d3";
import { binSelectionRow } from "../logic/scalability/index.js";
import { getTooltipAnchorProps } from "../logic/provenanceTooltip.js";

export default function SelectionBins({
    binning, trackWidth, value, tooltipId, widgetId, onRestore, selectedColor, historyColor,
}) {
    const [expanded, setExpanded] = useState(null);
    const { end, gaps, timed } = binning;
    const inset = Math.min(104, trackWidth * 0.46);
    const width = trackWidth - inset;
    const bins = binSelectionRow(binning, value, width);
    const latest = bins.at(-1)?.at(-1);
    const percent = x => 100 * x / end + "%";
    const label = r => timed ? r.start + "–" + r.stop + "s" : "#" + r.index;
    const stop = e => e.stopPropagation();
    return (
        <div style={{ position: "absolute", inset: 0, left: inset, height: 24, margin: "auto 0" }}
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
            {bins.flatMap(bin => bin[0].index === expanded ? bin.map(r => [r]) : [bin]).map(items => {
                const first = items[0], last = items.at(-1);
                const span = last.stop - first.start;
                const badge = "×" + items.length;
                const fill = last === latest ? selectedColor(last.start / end) : historyColor;
                const edge = color(fill).darker().formatHex();
                const range = items.length > 8 ? label(first) + " … " + label(last) : items.map(label).join(", ");
                const detail = widgetId + " · " + value + " " + badge + "\n" + range;
                const pixels = span * width / end;
                const action = items.length > 1 ? "Expand" : "Restore";
                return (
                    <button type="button" key={first.index} data-provenance-timeline-bar="true"
                        data-provenance-temporal-value={value} data-provenance-bin-count={items.length}
                        {...getTooltipAnchorProps(tooltipId, detail)}
                        aria-label={action + " " + detail}
                        onClick={() => items.length > 1 ? setExpanded(first.index) : onRestore(value)}
                        style={{
                            position: "absolute", top: 0, left: percent(first.start), width: percent(span),
                            minWidth: 1, height: 20, padding: 0, boxSizing: "border-box", cursor: "pointer",
                            background: fill, color: lab(fill).l < 50 ? "#fff" : "#222",
                            border: pixels < 3 ? "none" : "1px solid " + edge, borderRadius: 2, font: "600 12px/1 sans-serif",
                        }}>
                        {pixels >= badge.length * 8 + 5 && badge}
                        {span > 0 && <svg width="100%" height="3" viewBox={`0 0 ${span} 1`} preserveAspectRatio="none"
                            style={{ position: "absolute", left: 0, top: 20, pointerEvents: "none" }}>
                            <path stroke={edge} d={items.map(r => `M${r.start - first.start} .5h${r.stop - r.start}`).join("")} />
                        </svg>}
                    </button>
                );
            })}
        </div>
    );
}
