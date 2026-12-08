# Blur

`"blur"` groups existing provenance marks in the display while retaining the
source history and the original widgets' restore controls.

| Widget | View | Setting | Effect |
| --- | --- | --- | --- |
| SingleSlider | `aggregate_view` | `blur_options.blur` | Bin width in slider units. Zero shows the exact-value bars. |
| CheckboxGroup | `temporal_view` | `blur_options.threshold` | Maximum adjacent checked observations per segment on an option's track. Use 1 to show each observation. |

```js
const sliderScalability = {
    aggregate_view: { strategy: "blur", blur_options: { blur: 5 } },
};

const checkboxScalability = {
    temporal_view: { strategy: "blur", blur_options: { threshold: 3 } },
};
```

A slider bin counts interactions within its value range. Its latest
interaction supplies the color and the exact value restored on click.
Checkbox tracks preserve unchecked gaps. Their merged segments use the
latest observation for color, and clicks restore the actual checkbox set at
the indicated interaction or time.

[blurDefaults.js](./blurDefaults.js) configures the PW defaults for these
two views. An explicit view configuration takes precedence. Rebuild PW
after adjusting the defaults in a linked checkout.

Run `node playground/blur-smoothing/serve.mjs` from the repository root to
try both views.
