# Binning

Binning groups recorded interactions for display without changing history.

Set `strategy: "binning"` and choose a [BinGuru](https://github.com/exploropleth/binguru)
algorithm in `binning_options`. All numeric options must be integers of at least 1.

| `algorithm` | Active parameter |
| --- | --- |
| `defined_interval` | `defined_bin_interval` (default 5) in slider units, interactions or seconds |
| `equal_interval`, `geometric_interval`, `quantile` | `bin_count` (1–100, default 10) |
| `percentile` | Fixed cuts at P1, P10, P50, P90 and P99 |

Defined and equal intervals use the full axis. The other algorithms use slider
values, range endpoints or temporal event starts. BinGuru rounds cuts to integers.
Repeated cuts collapse and empty bins are omitted, so fewer bins may appear.
Original values and timestamps keep their precision. InputText groups by length.

## Temporal selection

RadioGroup, SingleSelectDropdown, CheckboxGroup, MultiSelectDropdown and InputText support
`temporal_view: { strategy: "binning" }`. A multi-selection interaction counts
once in each selected row. Restoring it restores the whole selection.
InputText uses one row per submitted string. Expand a group to inspect its
submissions. Restoring text requires `temporalHistoryRestore={true}`.
The Showcase defaults to `auto_binning: true`. Turn off Auto binning to select a BinGuru algorithm.
Without an algorithm or interval, Auto splits each option at large gaps first. A clear always breaks a group.
For selection widgets, gray marks show earlier groups and orange marks show the latest group per option.
InputText keeps the orange recency colors of None. A grouped block runs from the
oldest to the newest submission color. Expanding it reveals the original colors.
Bars span the same track behind the option labels as Checkbox. The thin line
inside each group shows actual selection intervals. Activate a group
to see individual records and activate a single record to restore its value.
Samples advance time without increasing counts. Baselines do not count.

For manual grouping use `binning_options: { auto_binning: false, bin_width: 17, gap_px: 24 }`
inside `temporal_view`. Width limits the full span, including intervening gaps.
The default is 17 interactions or 170 seconds. The default maximum gap is
24 CSS pixels. Providing a width
selects manual mode unless `auto_binning` is explicitly true.

## SuperProvenance temporal binning

Set `temporal_view: { strategy: "binning" }` on `SuperProvenanceWidget`.
The overview and all widget rows share bin boundaries along the merged
interaction sequence, not elapsed time. Each mark shows the count for its
row, and the overview shows the widget composition by color. A bin with one
record restores immediately; a bin with multiple records opens a list so you
can restore an exact interaction. A linked selection filters the counts and
records without moving the bin boundaries.

Use any of the algorithms above. The default is a fixed width of 5
interactions; `defined_bin_interval` (or legacy `bin_width`) sets the width.
The gap-based selection options do not apply to this shared axis.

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
- InputText uses `strategy: "binning"` without a width. It groups submissions
  by character length and counts each query, excluding baselines and samples.

SingleSlider defaults to binning when the aggregate view is omitted.
RangeSlider and InputText require explicit selection. Without an algorithm or interval, slider binning uses
[binningDefaults.js](./binningDefaults.js) for its default width.

Run `node playground/binning/serve.mjs` to compare both sliders.
