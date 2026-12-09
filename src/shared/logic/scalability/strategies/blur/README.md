# Blur

`"blur"` groups existing provenance marks in the display while retaining the
source history and the original widgets' restore controls.

| Widget | View | Setting | Effect |
| --- | --- | --- | --- |
| SingleSlider | `aggregate_view` | `blur_options.blur` | Bin width in slider units. Zero shows the exact-value bars. |
| CheckboxGroup | `temporal_view` | `blur_options.threshold` | Bin width on the history axis, in interactions or seconds. Each option shows one block per occupied bin. |
| InputText | `aggregate_view` | `strategy: "blur"` | One horizontal bar per exact character length, with each query's submission count encoded by its segment width. |
| InputText | `temporal_view` | `blur_options.threshold` | One block per occupied history interval and character length, using submissions or elapsed seconds. |

```js
const sliderScalability = {
    aggregate_view: { strategy: "blur", blur_options: { blur: 5 } },
};

const checkboxScalability = {
    temporal_view: { strategy: "blur", blur_options: { threshold: 3 } },
};
```

A slider bin counts interactions within its value range. Its latest
interaction supplies the exact value restored on click, and the bin uses
that value's original aggregate recency color.
Checkbox tracks use aligned, fixed-width bins. Each bin summarizes how
many observations had the option checked or unchecked, with orange and
grey stacked in proportion. Bins without observations are blank. The
stack summarizes counts and does not place changes in their original order.
A click restores the last actual state at or before the clicked position
within the bin, or its first observation if the click comes earlier.

InputText counts user-perceived characters (graphemes) where supported.
It includes repeat submissions and excludes the starting value and periodic
samples. The Temporal view shows the most recent query by default and updates
the displayed query as blocks are hovered or focused. Select a block to restore
its query. A temporal block takes its color and restore value from
the latest submission of its length in that interval. The default temporal
bin width is three submissions or seconds.

[blurDefaults.js](./blurDefaults.js) configures the PW defaults for these
two views. An explicit view configuration takes precedence. Rebuild PW
after adjusting the defaults in a linked checkout.

Run `node playground/blur-smoothing/serve.mjs` from the repository root to
try both views.
