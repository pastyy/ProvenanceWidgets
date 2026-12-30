import { memo } from "react";
import {
    getRangeBarSegments,
    normalizeRangeBarIndex,
} from "../logic/rangeSliderBarData.js";
import SliderSmoothingCurve from "./SliderSmoothingCurve.js";

const RangeSliderBars = ({
    provenance,
    binnedSegments,
    min,
    max,
    width,
    height,
    colorScheme,
    getBarProps,
    onRangeSelect,
    smoothingSamples,
    smoothingMethod,
    smoothingGradientKey,
}) => {
    const smoothingActive = smoothingSamples?.length > 0;
    const segments = binnedSegments ?? getRangeBarSegments(provenance, min, max);
    const maxCount = Math.max(1, ...segments.map(segment => segment.count));
    const indexDomain = binnedSegments
        ? [1, Math.max(1, ...segments.map(segment => segment.index))]
        : provenance?.domain?.get('index') ?? [0, 0];
    const latestIndex = indexDomain[1];
    const maxBarHeight = height * 0.8;
    const x = value => ((value - min) / (max - min)) * width;
    const recencyStops = segments.map(segment => ({
        offset: (((segment.low + segment.high) / 2) - min) / (max - min),
        color: colorScheme(normalizeRangeBarIndex(segment.index, indexDomain)),
    }));

    return (
        <svg
            role="group"
            aria-label="Range slider provenance bars"
            viewBox={`0 0 ${width} ${height}`}
            width={width}
            height={height}
            preserveAspectRatio="none"
            style={{ display: 'block', overflow: 'visible', pointerEvents: 'none' }}
        >
            {!smoothingActive && segments.map(segment => {
                const barHeight = (segment.count / maxCount) * maxBarHeight;
                const isLatest = segment.index === latestIndex;
                const restoreRange = segment.restoreRange ?? [segment.low, segment.high];

                const tooltipProps = segment.time
                    ? getBarProps?.([segment.low, segment.high], segment) ?? {}
                    : {};

                return (
                    <g key={`${segment.low}-${segment.high}`}>
                        <rect
                            x={x(segment.low)}
                            y={height - barHeight}
                            width={x(segment.high) - x(segment.low)}
                            height={barHeight}
                            fill={colorScheme(normalizeRangeBarIndex(segment.index, indexDomain))}
                            stroke={isLatest ? '#000' : 'none'}
                            strokeWidth={isLatest ? 2 : 0}
                            vectorEffect="non-scaling-stroke"
                            pointerEvents="none"
                        />
                        {segment.time && (
                            <rect
                                {...tooltipProps}
                                role="button"
                                tabIndex={0}
                                data-provenance-aggregate-range={
                                    `${segment.low},${segment.high}`
                                }
                                data-provenance-bin-count={binnedSegments ? segment.count : undefined}
                                aria-label={
                                    `Restore range to ${restoreRange[0]}–${restoreRange[1]}`
                                }
                                onClick={() => onRangeSelect?.(
                                    restoreRange,
                                    'history'
                                )}
                                onKeyDown={event => {
                                    if (
                                        event.key === 'Enter' ||
                                        event.key === ' '
                                    ) {
                                        event.preventDefault();
                                        onRangeSelect?.(
                                            restoreRange,
                                            'history'
                                        );
                                    }
                                }}
                                x={x(segment.low)}
                                y={0}
                                width={x(segment.high) - x(segment.low)}
                                height={height}
                                fill="transparent"
                                stroke="none"
                                pointerEvents="all"
                                style={{
                                    ...tooltipProps.style,
                                    cursor: onRangeSelect
                                        ? 'pointer'
                                        : 'default',
                                }}
                            />
                        )}
                    </g>
                );
            })}
            <SliderSmoothingCurve
                samples={smoothingSamples}
                method={smoothingMethod}
                min={min}
                max={max}
                width={width}
                height={height}
                scaleCount={count => (count / maxCount) * maxBarHeight}
                recencyStops={recencyStops}
                gradientKey={smoothingGradientKey}
            />
        </svg>
    );
};

export default memo(RangeSliderBars);
