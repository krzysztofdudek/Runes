---
id: html-svg-xlink-href-edge
language: html
category: import
expectation: edge
cites: "SVG 2, 16.1.6"
---

## Rule

Without `href`, `xlink:href` counts.

## Files

```html path=r/app/index.html
<svg><image xlink:href="../b/x.png"/></svg>
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
