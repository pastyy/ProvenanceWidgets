import { interpolateOranges } from "d3";
import { getTooltipAnchorProps } from "../logic/provenanceTooltip.js";
import {
    TEMPORAL_LINE_COLOR, TEMPORAL_LINE_WIDTH, TEMPORAL_POINT_DIAMETER, TEMPORAL_POINT_BORDER_WIDTH,
} from "../logic/sliderTemporal.js";

const formatValue = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 8, useGrouping: false });
const formatBinTooltip = (bin, mode, range) => {
    const interval = mode === "time" ? `Time: ${bin.lower}–${bin.upper}s`
        : `Interactions: ${Math.ceil(bin.lower) + 1}–${Math.ceil(bin.upper)}`;
    const mean = range ? `${formatValue.format(bin.low)}–${formatValue.format(bin.high)}` : formatValue.format(bin.low);
    return `${interval}\nCount: ${bin.count}\nMean: ${mean}`;
};

export default function SliderTemporalBins({ bins, mode, range, min, max, tooltip, onRestore }) {
    const valuePosition = value => `${max > min ? 100 * ((value - min) / (max - min)) : 50}%`;
    const endpoints = range ? ["low", "high"] : ["low"];
    const occupiedBins = bins.filter(bin => bin.count);
    const lineBins = mode === "time" ? occupiedBins : bins;
    const occupied = occupiedBins.map(bin => ({
        bin, color: interpolateOranges(0.3 + 0.7 * bin.recency),
    }));
    return (
        <g data-provenance-temporal-bins="true">
            {occupied.flatMap(({ bin, color }) => bin.radius > 0 ? endpoints.map(endpoint => (
                <circle key={`${bin.lower}-${endpoint}`} data-provenance-temporal-bin-bubble={endpoint}
                    cx={valuePosition(bin[endpoint])} cy={bin.center} r={bin.radius} fill={color} fillOpacity={0.2} />
            )) : [])}
            {lineBins.slice(1).flatMap((bin, index) => {
                const previous = lineBins[index];
                return bin.count && previous.count ? endpoints.map(endpoint => (
                    <line key={`${bin.lower}-${endpoint}`} data-provenance-temporal-line={endpoint}
                        x1={valuePosition(previous[endpoint])} y1={previous.center}
                        x2={valuePosition(bin[endpoint])} y2={bin.center}
                        stroke={TEMPORAL_LINE_COLOR} strokeWidth={TEMPORAL_LINE_WIDTH} />
                )) : [];
            })}
            {occupied.flatMap(({ bin, color }) => {
                const content = formatBinTooltip(bin, mode, range);
                const tooltipProps = getTooltipAnchorProps(tooltip, content, { style: { cursor: "pointer" } });
                return endpoints.map(endpoint => (
                    <circle key={`${bin.lower}-${endpoint}`} data-provenance-temporal-bin-point={endpoint}
                        cx={valuePosition(bin[endpoint])} cy={bin.center} fill={color}
                        r={(TEMPORAL_POINT_DIAMETER - TEMPORAL_POINT_BORDER_WIDTH) / 2}
                        stroke={TEMPORAL_LINE_COLOR} strokeWidth={TEMPORAL_POINT_BORDER_WIDTH}
                        {...tooltipProps} style={{ pointerEvents: "auto", cursor: "pointer" }}
                        role="button" tabIndex={0}
                        aria-label={`${content.replace(/\n/g, ". ")}. Restore latest interaction.`}
                        onClick={() => onRestore(bin.latest)}
                        onKeyDown={event => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            onRestore(bin.latest);
                        }} />
                ));
            })}
        </g>
    );
}
