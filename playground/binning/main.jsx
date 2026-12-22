import { useState } from "react";
import { createRoot } from "react-dom/client";
import "primereact/resources/themes/lara-light-cyan/theme.css";

import {
    Rangeslider,
    ProvenanceButton,
    ProvenanceProvider,
    Singleslider,
} from "../../src/index";
import "./styles.css";

const sliderId = "binning-example-slider";
const rangeId = "binning-example-range";
const sliderValues = [
    0, 2, 4, 7, 12, 17, 22, 23, 24, 26, 27, 29, 31, 32, 34, 37,
    44, 58, 62, 66, 75, 86, 94, 100, 72, 35, 30, 27,
];
function seed(widgetId, widgetType, baseline, values) {
    const end = Date.now() - 1000;
    return {
        schemaVersion: 2,
        widgetId,
        widgetType,
        mode: "interaction",
        sampleIntervalMs: 1000,
        data: [baseline, ...values].map((value, index) => ({
            value,
            timestamp: new Date(end - (values.length - index) * 1000).toISOString(),
            kind: index === 0 ? "baseline" : "interaction",
            source: index === 0 ? "initial" : "user",
        })),
    };
}

const sliderSeed = seed(sliderId, "single-slider", 25, sliderValues);
const rangeSeed = seed(rangeId, "range-slider", [10, 30], [
    [3, 23], [10, 35], [52, 88], [70, 95], [4, 32], [30, 75], [25, 55],
]);

function App() {
    const [binWidth, setBinWidth] = useState(5);
    const [rangeWidth, setRangeWidth] = useState(10);

    return (
        <>
            <header className="page-heading">
                <h1>Binning strategy</h1>
            </header>

            <div className="examples">
                <section className="example" aria-labelledby="slider-heading">
                    <div className="widget-heading">
                        <ProvenanceButton target={sliderId} />
                        <h2 id="slider-heading">Single Slider</h2>
                    </div>
                    <label className="setting">
                        <span>Bin width</span>
                        <input type="range" min={0} max={20} value={binWidth}
                            onChange={event => setBinWidth(event.target.valueAsNumber)} />
                        <output>{binWidth === 0 ? "Exact values" : `${binWidth} units`}</output>
                    </label>
                    <Singleslider
                        id={sliderId}
                        dataLabel="Example slider value"
                        min={0}
                        max={100}
                        showTicks
                        tickStep={20}
                        defaultValue={25}
                        provenance={sliderSeed}
                        scalability={{ aggregate_view: { strategy: "binning", binning_options: { bin_width: binWidth } } }}
                    />
                </section>

                <section className="example" aria-labelledby="range-heading">
                    <div className="widget-heading">
                        <ProvenanceButton target={rangeId} />
                        <h2 id="range-heading">Range Slider</h2>
                    </div>
                    <label className="setting">
                        <span>Bin width</span>
                        <input type="range" min={0} max={20} value={rangeWidth}
                            onChange={event => setRangeWidth(event.target.valueAsNumber)} />
                        <output>{rangeWidth === 0 ? "Exact values" : `${rangeWidth} units`}</output>
                    </label>
                    <Rangeslider
                        id={rangeId}
                        dataLabel="Example range"
                        min={0}
                        max={100}
                        showTicks
                        tickStep={20}
                        defaultValue={[10, 30]}
                        provenance={rangeSeed}
                        scalability={{ aggregate_view: { strategy: "binning", binning_options: { bin_width: rangeWidth } } }}
                    />
                </section>

            </div>
        </>
    );
}

createRoot(document.getElementById("root")).render(
    <ProvenanceProvider><App /></ProvenanceProvider>
);
