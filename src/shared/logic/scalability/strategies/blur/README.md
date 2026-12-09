# Blur

`"blur"` groups existing provenance marks in the display while retaining the
source history and the original widgets' restore controls. The number and
size of the resulting marks come from recorded values and counts. Smoothing
remains a separate strategy for numerical trends.

| Widget | View | Setting | Effect |
| --- | --- | --- | --- |
| SingleSlider | `aggregate_view` | `blur_options.blur` | Bin width in slider units. Zero shows the exact-value bars. |
| CheckboxGroup | `temporal_view` | `blur_options.threshold` | Bin width on the history axis, in interactions or seconds. Each option shows one block per occupied bin. |
| InputText | `aggregate_view` | `strategy: "blur"` | One horizontal bar per exact character length, with each query's submission count encoded by its segment width. |
| InputText | `temporal_view` | `strategy: "blur"` | The original history chart with horizontal positions based on each exact query's running appearance count. |

```js
const sliderScalability = {
    aggregate_view: { strategy: "blur", blur_options: { blur: 5 } },
};

const checkboxScalability = {
    temporal_view: { strategy: "blur", blur_options: { threshold: 3 } },
};

const inputTextScalability = {
    aggregate_view: { strategy: "blur" },
    temporal_view: { strategy: "blur" },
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
Its Aggregate bars include repeat submissions and exclude the starting value
and periodic samples. Each segment has the query's original recency color and
a width proportional to its submission count. Selecting a query restores
its exact text. Temporal Blur keeps the original dots, labels, colors, and
vertical history scale. The first submission of each query is placed at
appearance 1, the second at appearance 2, and so on. Dots at an identical
position are offset slightly. Time samples do not increase the count.

[blurDefaults.js](./blurDefaults.js) configures the PW defaults for the
SingleSlider Aggregate and CheckboxGroup Temporal views. An explicit view
configuration takes precedence. Enable InputText Blur explicitly.
Rebuild PW after adjusting the defaults in a linked checkout.

Run `node playground/blur-smoothing/serve.mjs` from the repository root to
try both views.
