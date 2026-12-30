import { useId } from "react";
import { color } from "d3";

export default function SelSmooth({ bars, blurRadius = 1.2, height = 24 }) {
    const id = useId().replace(/:/g, "");
    const filterId = `selection-bar-${id}`;
    return (
        <svg data-provenance-selection-smoothing="whole-bar" width="100%" height={height}
            viewBox={"0 0 100 " + height} preserveAspectRatio="none" overflow="hidden"
            aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            <defs>
                <filter id={filterId} x="-100%" y="0%" width="300%" height="100%"
                    colorInterpolationFilters="sRGB">
                    <feGaussianBlur stdDeviation={`${blurRadius} 0`} />
                </filter>
            </defs>
            <rect width="100" height={height} fill="#fff" />
            <g filter={blurRadius > 0 ? `url(#${filterId})` : undefined}>
                {bars.map(bar => (
                    <rect key={bar.key} x={parseFloat(bar.left)}
                        width={parseFloat(bar.width)} height={height} fill={bar.color}
                        stroke={color(bar.color)?.darker().formatHex()} strokeWidth="1"
                        vectorEffect="non-scaling-stroke" />
                ))}
            </g>
        </svg>
    );
}
