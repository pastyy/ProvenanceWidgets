import { interpolateOranges } from "d3";
import { getTooltipAnchorProps } from "../logic/provenanceTooltip.js";

export default function SliderAggregateBins({ bins, total, min, max, tooltip, label, onRestore }) {
    const span = max - min;
    const peak = bins.reduce((highest, bin) => Math.max(highest, bin.count), 1);

    return bins.map(bin => {
        const range = `[${bin.lower}, ${bin.upper}${bin.upper === max ? "]" : ")"}`;
        const description = `${label}: ${range}\nInteractions: ${bin.count}\nRestore value: ${bin.value}`;
        const tooltipProps = getTooltipAnchorProps(tooltip, description);
        return (
            <button
                key={bin.lower}
                type="button"
                {...tooltipProps}
                aria-label={description.replace(/\n/g, ". ")}
                data-provenance-aggregate-bin={range}
                data-provenance-bin-count={bin.count}
                onClick={() => onRestore(bin.value)}
                style={{
                    ...tooltipProps.style,
                    position: "absolute",
                    left: `${100 * (bin.lower - min) / span}%`,
                    bottom: 0,
                    width: `${100 * (bin.upper - bin.lower) / span}%`,
                    height: `${100 * bin.count / peak}%`,
                    boxSizing: "border-box",
                    padding: 0,
                    border: "1px solid #fff",
                    boxShadow: bin.latest === total - 1 ? "inset 0 0 0 1px #222" : undefined,
                    background: interpolateOranges(0.2 + 0.55 * bin.latest / Math.max(1, total - 1)),
                    pointerEvents: "auto",
                    cursor: "pointer",
                }}
            />
        );
    });
}
