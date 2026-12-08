import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { interpolateOranges } from "d3";
import "primereact/resources/themes/lara-light-cyan/theme.css";

import {
    CheckboxGroup,
    ProvenanceButton,
    ProvenanceProvider,
    Singleslider,
    useWidgetRegistry,
} from "../../src/index";
import "./styles.css";

const sliderId = "blur-example-slider";
const selectionId = "blur-example-selection";
const sliderValues = [
    0, 2, 4, 7, 12, 17, 22, 23, 24, 26, 27, 29, 31, 32, 34, 37,
    44, 58, 62, 66, 75, 86, 94, 100, 72, 35, 30, 27,
];
const selectionValues = [
    ["Chicken"], ["Chicken", "Beef"], ["Chicken", "Beef", "Lamb"],
    ["Chicken", "Lamb"], ["Chicken"], [],
    ["Beef"], ["Beef", "Lamb"], ["Chicken", "Beef", "Lamb"],
    ["Chicken", "Beef"], ["Chicken"], ["Chicken", "Lamb"],
    ["Lamb"], [], ["Beef"], ["Chicken", "Beef"],
    ["Chicken", "Beef", "Lamb"], ["Beef", "Lamb"], ["Lamb"],
    ["Chicken", "Lamb"], ["Chicken"], ["Chicken", "Beef"],
];
const choices = ["Chicken", "Beef", "Lamb"].map(value => ({ label: value, value }));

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
const selectionSeed = seed(selectionId, "checkbox-group", [], selectionValues);

function App() {
    const [blur, setBlur] = useState(5);
    const [threshold, setThreshold] = useState(3);
    const checkboxHeading = useRef(null);
    const { registrations } = useWidgetRegistry();
    const checkboxReady = registrations.has(selectionId);

    // Start on the native temporal view so the episode example is visible on load.
    useEffect(() => {
        if (!checkboxReady) return;
        checkboxHeading.current?.querySelector('[data-provenance-state="aggregate"]')?.click();
    }, [checkboxReady]);

    return (
        <>
            <header className="page-heading">
                <h1>Blur smoothing</h1>
                <div className="recency-key" aria-label="Color indicates recency">
                    <span>Older</span>
                    <i style={{ background: `linear-gradient(90deg, ${interpolateOranges(0.2)}, ${interpolateOranges(0.75)})` }} />
                    <span>Newer</span>
                </div>
            </header>

            <div className="examples">
                <section className="example" aria-labelledby="slider-heading">
                    <div className="widget-heading">
                        <ProvenanceButton target={sliderId} />
                        <h2 id="slider-heading">Single Slider</h2>
                    </div>
                    <label className="setting">
                        <span>Blur</span>
                        <input type="range" min={0} max={20} value={blur}
                            onChange={event => setBlur(event.target.valueAsNumber)} />
                        <output>{blur === 0 ? "Exact values" : `${blur} units`}</output>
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
                        scalability={{ aggregate_view: { strategy: "smoothing", smoothing_options: { blur } } }}
                    />
                </section>

                <section className="example" aria-labelledby="selection-heading">
                    <div className="widget-heading" ref={checkboxHeading}>
                        <ProvenanceButton target={selectionId} />
                        <h2 id="selection-heading">Checkbox Group</h2>
                    </div>
                    <label className="setting">
                        <span>Merge threshold</span>
                        <input type="range" min={1} max={8} value={threshold}
                            onChange={event => setThreshold(event.target.valueAsNumber)} />
                        <output>{threshold === 1 ? "1 record" : `${threshold} records`}</output>
                    </label>
                    <CheckboxGroup
                        id={selectionId}
                        dataLabel="Example selection"
                        data={choices}
                        optionLabel="label"
                        optionValue="value"
                        defaultSelected={[]}
                        provenance={selectionSeed}
                        scalability={{ temporal_view: { strategy: "smoothing", smoothing_options: { threshold } } }}
                    />
                </section>
            </div>
        </>
    );
}

createRoot(document.getElementById("root")).render(
    <ProvenanceProvider><App /></ProvenanceProvider>
);
