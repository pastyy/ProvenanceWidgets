import type { ProvenanceMode } from "@provenance-widgets/core";

// #region Shared types

export type ScalabilityStrategy =
  | "none"
  | "zoom_in"
  | "clipping"
  | "smoothing"
  | "window"
  | "binning"
  | "composite";

export interface ScalabilityComparison {
  lt?: number;
  lte?: number;
  gt?: number;
  gte?: number;
  eq?: number;
}

export interface ScalabilityCondition {
  interactions?: ScalabilityComparison;
  time?: ScalabilityComparison;
  all?: ScalabilityCondition[];
  any?: ScalabilityCondition[];
}

export type TemporalScalabilityAction =
  | { strategy: "binning"; binning_options?: TemporalBinningOptions }
  | { strategy: "clipping"; clipping_options?: TemporalClippingOptions }
  | { strategy: "zoom_in"; zoom_in_options?: TemporalZoomInOptions }
  | { strategy: "smoothing"; smoothing_options?: SmoothingOptions };

export type AggregateScalabilityAction =
  | { strategy: "binning"; binning_options?: AggregateBinningOptions }
  | { strategy: "clipping"; clipping_options?: AggregateClippingOptions }
  | { strategy: "smoothing"; smoothing_options?: SmoothingOptions }
  | { strategy: "window"; window_options?: WindowOptions };

export interface ScalabilityRule<TAction> {
  when: ScalabilityCondition;
  apply: TAction[];
}

export interface CompositeViewScalability<TAction> {
  strategy: "composite";
  rules?: ScalabilityRule<TAction>[];
  default?: TAction[];
}

export interface ScalabilityThresholdTrigger {
  /** Defaults to "interaction". */
  type?: ProvenanceMode;
  /** Recorded interactions or elapsed seconds. */
  threshold?: number;
}

// #endregion

// #region Temporal zoom

// Reserved for aggregate zoom.
// export type AggregateScalabilityTriggerType =
//   | ProvenanceMode
//   | "on_range_over";

export type TemporalZoomMode =
  | "interactions"
  | "values"
  | "interactions-values";

export type TemporalZoomVisibility =
  | "all-active"
  | "after-trigger"
  | "off"
  | "always-shown"
  | "after-threshold";

export interface TemporalZoomInOptions {
  /** Defaults to all supported modes. */
  modes?: TemporalZoomMode[];
  /** Defaults to "all-active". The legacy names "always-shown" and "after-threshold" are also accepted. */
  visibility?: TemporalZoomVisibility;
  /** Defaults to 50 interactions or 3600 seconds. */
  trigger?: ScalabilityThresholdTrigger & {
    /** Zoom at the threshold regardless of tool visibility. Off by default. */
    auto_zoom?: boolean;
  };
}

// #endregion

// #region Clipping

/** Show recent history without deleting older records. */
export interface ClippingOptions {
  /** Missing or invalid thresholds use max(1, floor(widgetWidth / 10)). */
  trigger?: ScalabilityThresholdTrigger;
}

export type TemporalClippingOptions = ClippingOptions;
export type AggregateClippingOptions = ClippingOptions;

// #endregion

// #region Smoothing

export interface SavgolSmoothingOptions {
  /** Odd number of samples, at least 3. Defaults to 5. */
  window_size?: number;
  /** Coefficient count from 1 to window_size - 1. Default 3 fits a quadratic. */
  degree?: number;
}

export interface GaussianSmoothingOptions {
  /** Standard deviation in axis units. Must be positive. Defaults to 2. */
  sigma?: number;
  /** Positive multiplier for sigma. Default cutoff is 3 × sigma. */
  truncate?: number;
}

export interface BsplineSmoothingOptions {
  /** Polynomial degree from 1 to 5. Defaults to 3 (cubic). */
  degree?: number;
  /** Ranges from 0 (unpenalized spline) to 1 (straight line). Defaults to 0.5. */
  smoothing_factor?: number;
  /** Distance between knots in axis units. Must be positive. Defaults to 10. */
  knot_spacing?: number;
}

export type SmoothingMethods =
  | {
      type: "savgol";
      options: SavgolSmoothingOptions;
    }
  | {
      type: "gaussian";
      options: GaussianSmoothingOptions;
    }
  | {
      type: "bspline";
      options: BsplineSmoothingOptions;
    };

/** The slider axis uses values in aggregate views and records or seconds in temporal views. */
export interface SmoothingOptions {
  /** Selection and SuperProvenance timelines use whole-track blur as a percentage of track width. Defaults to 1.2. Set to 0 to disable. */
  blur_radius?: number;
  /** Defaults to "savgol". */
  method?: SmoothingMethods;
  /** Smoothing starts after 50 interactions by default, or 3600 seconds for a time trigger. */
  trigger?: ScalabilityThresholdTrigger;
}

// #endregion

// #region Binning

export type BinningAlgorithm =
  | "defined_interval"
  | "equal_interval"
  | "geometric_interval"
  | "exponential_interval"
  | "quantile"
  | "percentile"
  | "box_plot"
  | "standard_deviation"
  | "maximum_breaks"
  | "pretty_breaks"
  | "ck_means"
  | "head_tail_breaks"
  | "fisher_jenks"
  | "unclassed"
  | "unique"
  | "manual_interval"
  | "resiliency";

export interface BinningOptions {
  algorithm?: BinningAlgorithm;
  /** Positive integer, 1–100. Percentile uses fixed breaks. */
  bin_count?: number;
  /** Positive integer in slider units, interactions or seconds. */
  defined_bin_interval?: number;
  /** Legacy positive integer width for sliders and gap-based timelines. */
  bin_width?: number;
  bin_breaks?: readonly number[];
}

export interface TemporalBinningOptions extends BinningOptions {
  /** Gap-based grouping defaults to Auto when no algorithm or width is set. */
  auto_binning?: boolean;
  /** Positive integer gap in CSS pixels. Defaults to 24. */
  gap_px?: number;
  /** Reports automatic groups per option for switching to manual mode. */
  on_auto_bins?: (value: unknown, row: { starts: number[]; span: number; gap: number }) => void;
  /** Preserve these one-based interaction boundaries until the manual limits are edited. */
  bin_starts?: number[];
}

export type AggregateBinningOptions = BinningOptions;

// #endregion

// #region Windowing

/** Both sliders support windowing with integer min and max values. */
export interface WindowOptions {
  /** Visible span in slider units. Use a positive integer or omit for the full range. */
  window_size?: number;
  /** Integer left edge, clamped to [min, max - window_size]. Defaults to min. */
  window_start?: number;
}

// #endregion

// #region View settings

export interface TemporalSingleViewScalability {
  /** Defaults to zoom_in; none disables zoom, clipping, and smoothing. */
  strategy?: Exclude<ScalabilityStrategy, "window" | "composite">;
  binning_options?: TemporalBinningOptions;
  zoom_in_options?: TemporalZoomInOptions;
  clipping_options?: TemporalClippingOptions;
  smoothing_options?: SmoothingOptions;
}

export interface AggregateSingleViewScalability {
  /** Defaults to "none". SingleSlider uses "binning" if aggregate_view is omitted. */
  strategy?: Exclude<ScalabilityStrategy, "zoom_in" | "composite">;
  clipping_options?: AggregateClippingOptions;
  smoothing_options?: SmoothingOptions;
  binning_options?: AggregateBinningOptions;
  /** Applies only to sliders with strategy "window". */
  window_options?: WindowOptions;
}

export type TemporalViewScalability = TemporalSingleViewScalability |
  CompositeViewScalability<TemporalScalabilityAction>;

export type AggregateViewScalability = AggregateSingleViewScalability |
  CompositeViewScalability<AggregateScalabilityAction>;

export interface ScalabilityOptions {
  temporal_view?: TemporalViewScalability;
  aggregate_view?: AggregateViewScalability;
}

// #endregion
