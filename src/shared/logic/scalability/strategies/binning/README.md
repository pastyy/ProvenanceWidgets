# Aggregate binning

Binning groups recorded interactions for display. It preserves the original
history and leaves the temporal view unchanged.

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
