# Binning

Binning groups recorded interactions for display without changing history.

## Temporal selection

SingleSelectDropdown and RadioGroup support `temporal_view: { strategy: "binning" }`.
Auto splits each option at large gaps first. A clear always breaks a group.
Gray marks show earlier groups and orange marks show the latest group per option.
Bars span the same track behind the option labels as Checkbox. The thin line
inside each group shows actual selection intervals. Activate a group
to see individual records and activate a single record to restore its value.
Samples advance time without increasing counts. Baselines do not count.

For manual grouping use `binning_options: { auto_binning: false, bin_width: 17, gap_px: 24 }`
inside `temporal_view`. Width limits the full span, including intervening gaps.
The default is 17 interactions or 170 seconds. The default maximum gap is
24 CSS pixels. A width of zero restores the native timeline. Providing a width
selects manual mode unless `auto_binning` is explicitly true.

## Aggregate binning

```js
const scalability = {
    aggregate_view: { strategy: "binning", binning_options: { bin_width: 5 } },
};
```

Both sliders measure width in slider units from the domain minimum. Zero
preserves the native bars. The final bin ends at the domain maximum.

- SingleSlider counts each value in one bin. Clicking restores its latest value.
- RangeSlider counts a selection once in every bin it overlaps. Touching only
  an endpoint does not count. Clicking or pressing Enter or Space restores the
  latest selection that overlapped the bin. Grids exceeding 10,000 bins fall
  back to native bars to bound rendering cost.
- InputText uses `strategy: "binning"` without a width. It groups submissions
  by character length and counts each query, excluding baselines and samples.

SingleSlider defaults to binning when the aggregate view is omitted.
RangeSlider and InputText require explicit selection. Slider binning uses
[binningDefaults.js](./binningDefaults.js) when the width is omitted.

Run `node playground/binning/serve.mjs` to compare both sliders.
