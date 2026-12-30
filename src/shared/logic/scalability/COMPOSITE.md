# Composite scalability

Use `strategy: "composite"` inside either `scalability.temporal_view` or
`scalability.aggregate_view`. React and Web Components use the same object;
Web Components receive it through their `scalability` property (or `widgetProps`).
It can be serialized to JSON: conditions are data, not JavaScript callbacks.

```js
const scalability = {
  temporal_view: {
    strategy: "composite",
    rules: [
      { when: { interactions: { lt: 20 } }, apply: [] },
      {
        when: { interactions: { lt: 100 } },
        apply: [
          {
            strategy: "clipping",
            clipping_options: {
              trigger: { type: "interaction", threshold: 50 },
            },
          },
          {
            strategy: "zoom_in",
            zoom_in_options: {
              modes: ["interactions"],
              visibility: "after-trigger",
              trigger: { type: "interaction", threshold: 20, auto_zoom: true },
            },
          },
        ],
      },
    ],
    default: [
      {
        strategy: "smoothing",
        smoothing_options: {
          method: { type: "gaussian", options: { sigma: 2 } },
        },
      },
    ],
  },
  aggregate_view: {
    strategy: "composite",
    default: [
      {
        strategy: "clipping",
        clipping_options: { trigger: { type: "interaction", threshold: 50 } },
      },
      {
        strategy: "smoothing",
        smoothing_options: {
          method: { type: "gaussian", options: { sigma: 2 } },
        },
      },
      { strategy: "window", window_options: { window_size: 20, window_start: 30 } },
    ],
  },
};
```

The aggregate example uses Slider capabilities. Strategy options retain their
existing `*_options` names and defaults. Each action owns its options; fields
beside `rules` and `default` are not inherited by actions. Only composite views
read `rules` and `default`; existing single-strategy behavior is unchanged.

## Conditions and branch selection

- `interactions`: count of `kind: "interaction"` records in the full source
  history. Baselines and time samples do not increase it. Multi-selection
  changes count as one event, not one event per changed option.
- `time`: recorded elapsed seconds, computed from the earliest and latest valid
  history timestamps, including baseline/sample records. Fewer than two valid
  timestamps yield zero. There is no wall-clock timer.
- Comparisons: `lt`, `lte`, `gt`, `gte`, `eq`; values must be finite nonnegative
  numbers. Multiple comparisons or fields in one object are ANDed.
- `all: [...]` and `any: [...]` combine nonempty arrays of nested conditions.

```js
when: {
  interactions: { gte: 50, lt: 100 },
  any: [{ time: { gte: 60 } }, { interactions: { gte: 80 } }],
}
```

Evaluate rules top to bottom like `if / else if`. Use only the first matching
rule's `apply`. Do not merge later rules or `default`. For `< 300` followed by
`> 200`, 201 through 299 select the first rule; 300 selects the second.
Re-evaluate when history/configuration changes, always using full source history,
never the clipped or zoomed display. If none match, use `default` (`else`).
Omitted `rules` and `default` mean empty arrays. `apply: []` explicitly disables
all scalability strategies and stops matching; the normal base view remains.

## Combinations and execution order

| View | Allowed strategies |
| --- | --- |
| Temporal | `clipping`, `zoom_in`, `smoothing`, `binning` |
| Aggregate | `clipping`, `smoothing`, `window`, `binning` |

These actions can appear individually or in combination, except `binning` and
`smoothing` cannot appear in the same `apply` or `default`. Different branches
may use them separately.

`window` remains SingleSlider/RangeSlider-only, with integer value domains.
Smoothing still depends on widget capabilities: numeric curves for Sliders,
blurred temporal tracks for categorical widgets and SuperProvenance.
SuperProvenance ignores composite aggregate smoothing actions while clipping
still applies. Its standalone aggregate smoothing remains available. InputText
temporal smoothing can be combined with Clipping, Zoom In, or both.

| Binning view | Supported widgets | Combinations with binning |
| --- | --- | --- |
| Temporal | SuperProvenance, RadioGroup, CheckboxGroup, SingleSelectDropdown, MultiSelectDropdown, InputText | Clipping, Zoom In, or both |
| Aggregate | SingleSlider, RangeSlider | Clipping, Window, or both |

On other widgets, binning is ignored and any supported actions still apply.
InputText does not bin aggregate suggestions, even with a legacy standalone
aggregate `binning` configuration.
Aggregate zoom is not implemented. `none`, nested composite and duplicate
strategies are not allowed in action arrays; use `[]` to select no strategies.

Array order does not determine execution order:

- Temporal: clip history first. InputText fits its trajectory to the visible
  submissions, while the smoothing trigger uses the full source history.
  With Zoom In and Binning, bin the records in
  the selected range. Clearing zoom restores the binned overview of the
  retained period. When receiving a cross-filter selection, keep the overview
  bin boundaries and count only matching records.
- Aggregate: clip history, then rebuild aggregates and smooth or bin over the
  original value domain. Fixed/equal interval bins use the whole domain;
  distribution-based boundaries, bin counts and restore targets use retained
  records only. Window scroll changes visibility, not the bins.

All changes are display-only. Source records, exports, selected values and
restore targets stay intact. Zooming and scrolling do not record new history.

## Triggers and view state

A selected branch makes its strategies eligible. Smoothing still checks its
own trigger. `default` has the same policy as `apply`.

- Clipping's `trigger.type` and `threshold` still specify the retained history
  window. Activating a last-50-events window at event 20 hides nothing yet.
  Missing clipping thresholds still wait for measured widget width.
- Smoothing honors its activation threshold in both `apply` and `default`.
  Defaults are 50 interactions, or 3,600 seconds for a time trigger. Numerical
  smoothing still needs valid data and enough samples for the selected method.
- Zoom's `visibility: "after-trigger"` becomes active when its branch is selected.
  `visibility: "off"` and `temporalBrush: false` remain effective.
- `auto_zoom: true` initializes when zoom is enabled or its effective configuration
  changes, delayed until enough data exists. In interaction mode, non-slider
  widgets and SuperProvenance refresh the trailing threshold-sized range on new
  interactions. Sliders and time-mode widgets retain their existing selection
  behavior on appends; equivalent branch updates do not reinitialize auto zoom.

Zoom's full domain is the retained clipping window. Clearing zoom returns to
that window, not to hidden history. Moving clipping windows intersect existing
zoom selections; disjoint selections reset to the full retained window.
Branches with equivalent zoom/window options preserve user view state. Removing
and re-enabling a strategy initializes it from its configuration. Window size,
start and resize behavior otherwise follow the existing window contract.

Manual temporal zoom publishes selections through `<ProvenanceProvider
crossFilter>` just like standalone Zoom In. Clearing the brush or leaving an
active Zoom In branch releases its linked selection. Automatic zoom stays local.

## Validation and checks

Empty conditions or groups, unknown metrics/operators/actions, invalid comparison
values, duplicate actions, wrong-view strategies and binning together with
smoothing in a branch invalidate the entire
composite view, including errors in currently unmatched branches. That view
uses no strategies and emits a deduplicated warning; the other view is unaffected.
Strategy parameter defaults/normalization continue to apply after structural
validation. Widget support is not extended by composite configuration.

Public TypeScript types are exported from the package root, including
`ScalabilityCondition`, `ScalabilityRule`, `TemporalScalabilityAction`,
`AggregateScalabilityAction` and `CompositeViewScalability`.

Run `npm test` for resolver, combination, DOM interaction and type-contract tests;
run `npm run verify` for typechecking and React/Web Components builds.
