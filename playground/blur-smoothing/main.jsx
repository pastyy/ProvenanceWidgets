import { useState } from "react";
import { createRoot } from "react-dom/client";
import { interpolateOranges } from "d3";
import "primereact/resources/themes/lara-light-cyan/theme.css";

import { ProvenanceProvider, RadioGroup, Singleslider } from "../../src/index";
import {
    binSliderHistory,
    mergeSelectionEpisodes,
} from "../../src/shared/logic/scalability/strategies/smoothing/blur.js";
import "./styles.css";

const sliderId = "blur-example-slider";
const selectionId = "blur-example-selection";
const min = 0;
const max = 100;
const sliderValues = [
    0, 2, 4, 7, 12, 17, 22, 23, 24, 26, 27, 29, 31, 32, 34, 37,
    44, 58, 62, 66, 75, 86, 94, 100, 72, 35, 30, 27,
];
const selectionValues = [
    "A", "A", "A", "A", "B", "B", "C", "C", "C", "C", "C", "B",
    "A", "A", "A", "B", "B", "B", "B", "C", "C", "A",
];
const choices = ["A", "B", "C"].map(value => ({ label: value, value }));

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
// Import repeated observations so the demo shows episode merging immediately.
const selectionSeed = seed(selectionId, "radio-group", "B", selectionValues);

const selectInteractions = provenance => provenance.data.filter(({ kind }) => kind === "interaction");
const recencyColor = (index, total) =>
    interpolateOranges(0.2 + 0.55 * index / Math.max(1, total - 1));

function SliderAggregate({ interactions, blur }) {
    const bins = binSliderHistory(interactions, { min, max, blur });
    const peak = Math.max(1, ...bins.map(bin => bin.count));
    const span = max - min;

    return (
        <div className="aggregate" role="group" aria-label="Slider aggregate history">
            {bins.map(bin => {
                const point = bin.lower === bin.upper;
                const left = point ? Math.max(min, bin.lower - 0.5) : bin.lower;
                const right = point ? Math.min(max, bin.upper + 0.5) : bin.upper;
                const label = point
                    ? String(bin.lower)
                    : `[${bin.lower}, ${bin.upper}${bin.upper === max ? "]" : ")"}`;
                const description = `${label} · ${bin.count} ${bin.count === 1 ? "interaction" : "interactions"}`;
                return (
                    <span
                        key={bin.lower}
                        className="aggregate-bin"
                        role="img"
                        aria-label={description}
                        title={description}
                        data-count={bin.count}
                        style={{
                            left: `${100 * (left - min) / span}%`,
                            width: `${100 * (right - left) / span}%`,
                            height: `${100 * bin.count / peak}%`,
                            backgroundColor: recencyColor(bin.latest, interactions.length),
                        }}
                    />
                );
            })}
        </div>
    );
}

function SelectionTimeline({ interactions, threshold }) {
    const episodes = mergeSelectionEpisodes(interactions, { threshold });

    return (
        <div className="selection-history">
            <div className="selection-track" role="group" aria-label="Selection interaction history">
                {episodes.map(episode => {
                    const start = episode.start + 1;
                    const end = episode.start + episode.count;
                    const position = start === end ? String(start) : `${start}–${end}`;
                    const description = `${episode.value} · interactions ${position}`;

                    return (
                        <span
                            key={episode.start}
                            className="selection-episode"
                            role="img"
                            aria-label={description}
                            title={description}
                            data-count={episode.count}
                            style={{
                                flexGrow: episode.count,
                                backgroundColor: recencyColor(episode.latest, interactions.length),
                            }}
                        >
                            {episode.value}
                        </span>
                    );
                })}
            </div>
            <div className="history-axis"><span>1</span><span>{interactions.length}</span></div>
        </div>
    );
}

function App() {
    const [blur, setBlur] = useState(5);
    const [threshold, setThreshold] = useState(3);
    const [sliderHistory, setSliderHistory] = useState(sliderSeed);
    const [selectionHistory, setSelectionHistory] = useState(selectionSeed);

    return (
        <>
            <header className="page-heading">
                <h1>Blur smoothing</h1>
                <div className="recency-key" aria-label="Color indicates recency">
                    <span>Older</span>
                    <i style={{ background: `linear-gradient(90deg, ${recencyColor(0, 2)}, ${recencyColor(1, 2)})` }} />
                    <span>Newer</span>
                </div>
            </header>

            <div className="examples">
                <section className="example" aria-labelledby="slider-heading">
                    <h2 id="slider-heading">Single Slider</h2>
                    <label className="setting">
                        <span>Blur</span>
                        <input type="range" min={0} max={20} value={blur}
                            onChange={event => setBlur(event.target.valueAsNumber)} />
                        <output>{blur === 0 ? "Exact values" : `${blur} units`}</output>
                    </label>
                    <div className="slider-example">
                        <SliderAggregate interactions={selectInteractions(sliderHistory)} blur={blur} />
                        <Singleslider
                            id={sliderId}
                            dataLabel="Example slider value"
                            min={min}
                            max={max}
                            showTicks
                            tickStep={20}
                            defaultValue={25}
                            visualize={false}
                            provenance={sliderSeed}
                            onProvenanceChange={setSliderHistory}
                        />
                    </div>
                </section>

                <section className="example" aria-labelledby="selection-heading">
                    <h2 id="selection-heading">Radio Group</h2>
                    <label className="setting selection-setting">
                        <span>Merge threshold</span>
                        <input type="range" min={1} max={8} value={threshold}
                            onChange={event => setThreshold(event.target.valueAsNumber)} />
                        <output>{threshold === 1 ? "1 record" : `${threshold} records`}</output>
                    </label>
                    <SelectionTimeline interactions={selectInteractions(selectionHistory)} threshold={threshold} />
                    <RadioGroup
                        id={selectionId}
                        dataLabel="Example selection"
                        data={choices}
                        optionLabel="label"
                        optionValue="value"
                        defaultSelected="B"
                        visualize={false}
                        provenance={selectionSeed}
                        onProvenanceChange={setSelectionHistory}
                    />
                </section>
            </div>
        </>
    );
}

createRoot(document.getElementById("root")).render(
    <ProvenanceProvider><App /></ProvenanceProvider>
);
