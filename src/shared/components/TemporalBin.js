import { getTooltipAnchorProps } from "../logic/provenanceTooltip.js";

export function temporalBinRange(lower, upper, timed) {
    if (!timed) return `Interactions: ${Math.ceil(lower) + 1} to ${Math.max(Math.ceil(lower) + 1, Math.ceil(upper))}`;
    const format = value => Number(value.toFixed(3));
    return `Time: ${format(lower)} to ${format(upper)} s`;
}

export default function TemporalBin({ left, width, count, peak, tooltip, content, color, children, ...attributes }) {
    const anchor = getTooltipAnchorProps(tooltip, content, { focusable: false, hoverOnly: true });
    return <div {...attributes} {...anchor} aria-label={anchor["aria-label"] ?? content.replace(/\n/g, ". ")}
        title={tooltip ? undefined : content}
        data-provenance-temporal-bin="true" data-provenance-bin-count={count}
        style={{
            ...anchor.style, cursor: "help", position: "absolute", display: "flex", flexDirection: "column",
            boxSizing: "border-box", left: width === 0 && left === 100 ? "calc(100% - 1px)" : `${left}%`,
            width: width === 0 ? "1px" : `${width}%`, top: "50%", transform: "translateY(-50%)",
            height: `${count / peak * 100}%`, backgroundColor: color,
        }}>
        {children}
    </div>;
}
