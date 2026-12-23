import { resolveScalability } from "../../composite.js";
import { smoothConfig } from "./config.js";
import { shouldSmooth } from "./trigger.js";
import { sliderAggPoints } from "./adapters/sliderAgg.js";
import { smoothSavgol } from "./savgol.js";
import { smoothGaussian } from "./gaussian.js";
import { smoothBspline } from "./bspline.js";

const methods = { savgol: smoothSavgol, gaussian: smoothGaussian, bspline: smoothBspline };

export function sliderAggSmooth({ scalability, records = [], ...domain }) {
    scalability = resolveScalability(scalability, records);
    const config = smoothConfig(scalability);
    if (!config.enabled || !shouldSmooth(records, config.trigger)) return [];
    const samples = sliderAggPoints(domain);
    return methods[config.method.type](samples, config.method.options).map(sample => ({
        ...sample, count: Math.max(0, sample.count),
    }));
}
