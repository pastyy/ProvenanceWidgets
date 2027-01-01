# Binning

Binning groups recorded interactions for display without changing history.

Set `strategy: "binning"` and choose a [BinGuru](https://github.com/exploropleth/binguru)
algorithm in `binning_options`. The same names work in all views that support
binning, in both React and Web Components.

| `algorithm` | Public option or fixed behavior |
| --- | --- |
| `defined_interval` | `defined_bin_interval` (`bin_width` is an alias; default 5 for selection timelines) in slider units, interactions or seconds |
| `equal_interval`, `geometric_interval`, `quantile` | `bin_count` (1–100, default 10) |
| `percentile` | Fixed cuts at P1, P10, P50, P90 and P99 |
| `exponential_interval`, `standard_deviation`, `maximum_breaks`, `pretty_breaks`, `ck_means`, `fisher_jenks`, `resiliency` | `bin_count` (1 to 100, default 10) |
| `box_plot` | Quartiles and Tukey fences (1.5 times the IQR) |
| `head_tail_breaks` | Recursively splits the upper tail at its mean |
| `manual_interval` | `bin_breaks`: explicit integer cuts, e.g. `[-10, 0, 20]` |
| `unique` | Separates distinct observed values or event positions |
| `unclassed` | No interior cuts; one bin across the view axis |

The widget API exposes all 17 algorithm names, not every BinGuru 1.0.1 setting.
`standard_deviation` uses BinGuru's `meanAsBinBoundary: false` and `sdfactor: 1`;
`resiliency` does not expose the method list or precomputed method results.
BinGuru's constructor `precision` is not configurable through `binning_options`.

Defined, equal and manual intervals use the view axis. Distribution-based
algorithms use slider values, range endpoints or temporal event starts. Cuts
are sorted, deduplicated and clipped to the axis interior. Most algorithms
round cuts to integers; `unique` uses midpoints (which may be fractional).
Original values and timestamps keep their precision. Duplicate observations,
small histories and axis limits can yield fewer bins than requested.

Manual breaks use slider units in aggregate views and relative seconds or
interaction positions in temporal views. SuperProvenance always uses merged
interaction positions. The manual list can be empty and accepts at most 9,999 cuts.

Exponential Interval fits the positive growth ratio numerically instead of
calling BinGuru's symbolic solver in the render path. Resiliency votes across
equal interval, quantile, maximum breaks and CKMeans. Fisher-Jenks uses at most
512 evenly spaced sorted observations to compute cuts, and falls back to CKMeans
if BinGuru cannot backtrack a valid partition. All observations still count toward
the displayed bins. None of the algorithms needs a CDN.

See [Composite scalability](../../COMPOSITE.md) for supported combinations
and the order in which clipping, binning, zooming and scrolling apply.

## Temporal selection

RadioGroup, SingleSelectDropdown, CheckboxGroup, MultiSelectDropdown and InputText support
`temporal_view: { strategy: "binning" }`. Rows share the same timeline and
count scale. Distribution-based algorithms such as `quantile` and `ck_means`
compute cuts from each row's own interactions, within that row's observed
span. A single instant in time mode appears as a thin mark. Defined, equal and
manual intervals still use shared cuts; `unclassed` uses one bin across the axis.
The default is a fixed width of 5 interactions or seconds. Use
`defined_bin_interval` (or `bin_width`) to change that width, or choose a
distribution-based algorithm to see per-row boundaries.

Each bar is centered vertically. Its width is the bin's interval, its height
is proportional to the count, and its color reflects the latest visible
interaction in that bin. Empty bins leave their intervals unpainted without
compressing the axis. Hover for the interval and count; bins do not restore history.

A multi-selection counts once in each selected row. InputText uses one row per
submitted string. Clears do not add a count or split a bin. Samples advance time
without adding counts, and baselines do not count. Linked selections change counts
and recency without moving the cuts or rescaling the heights.

## SuperProvenance temporal binning

Set `temporal_view: { strategy: "binning" }` on `SuperProvenanceWidget`.
The overview and all widget rows share bin boundaries along the merged
interaction sequence, not elapsed time. Bar height represents count, and all
bars are vertically centered. The overview stacks component colors by count;
each widget row uses its component color. Hover for the interval, total, and
in the overview, the count by widget. A linked selection filters counts without
moving the cuts or rescaling the heights.

Use any of the algorithms above. The default is a fixed width of 5
interactions; `defined_bin_interval` (or legacy `bin_width`) sets the width.

## Slider temporal binning

Set `temporal_view: { strategy: "binning", binning_options: { defined_bin_interval: 5 } }`
on SingleSlider or RangeSlider. The same algorithms and parameters above
apply (including legacy `bin_width`). Width is measured in interactions or
elapsed seconds. Composite combinations do not apply.

Only interactions contribute to counts and means. In time mode, baseline and
sample records can extend the axis. The vertical axis marks bin starts and a
last partial bin ends at the end of history. Each bin's mean is centered
vertically in its interval; RangeSlider averages the two endpoints separately.
In time mode, straight lines connect occupied bins across empty intervals;
empty bins have no points. In interaction mode, lines connect adjacent occupied bins.

The translucent circle's diameter is proportional to count. The densest bin
sets the scale so its circle fills the interval without crossing its bounds;
in interaction mode every occupied bin fills its interval. Both circles use the
same recency color based on the bin's latest interaction. Hover or focus the
solid center for the interval, count and mean. Activating it restores the
bin's latest real interaction, not its mean.

## Aggregate binning

```js
const scalability = {
    aggregate_view: {
        strategy: "binning",
        binning_options: { algorithm: "defined_interval", defined_bin_interval: 5 },
    },
};
```

Both sliders measure width in slider units from the domain minimum. The final
bin ends at the domain maximum. Legacy `bin_width` is still accepted.

- SingleSlider counts each value in one bin. Clicking restores its latest value.
- RangeSlider counts a selection once in every bin it overlaps. Touching only
  an endpoint does not count. Clicking or pressing Enter or Space restores the
  latest selection that overlapped the bin. Grids exceeding 10,000 bins fall
  back to native bars to bound rendering cost.
SingleSlider defaults to binning when the aggregate view is omitted.
RangeSlider requires explicit selection. Without an algorithm or interval, slider binning uses
[binningDefaults.js](./binningDefaults.js) for its default width.

Run `node playground/binning/serve.mjs` to compare both sliders.
