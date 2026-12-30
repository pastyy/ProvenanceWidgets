export { smoothConfig, resolveCategoricalTemporalSmoothing, resolveTextTemporalSmoothing } from "./config.js";
export { shouldSmooth } from "./trigger.js";
export { smoothSavgol } from "./savgol.js";
export { smoothGaussian } from "./gaussian.js";
export { smoothBspline } from "./bspline.js";
export { sliderAggPoints } from "./adapters/sliderAgg.js";
export { sliderAggSmooth as resolveSliderAggregateSmoothing } from "./sliderAgg.js";
export { timeSmoothView as resolveSliderTemporalSmoothing } from "./sliderTime.js";
export { textHistory, textTracks, textTrajectory } from "./text.js";
