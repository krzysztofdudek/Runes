---
id: html-svg-href-wins-over-xlink-edge
language: html
category: trap
expectation: edge
cites: "SVG 2, 16.1.7"
---

## Rule

`href` wins over `xlink:href`.

## Files

```html path=r/app/index.html
<svg><use href="../b/s.svg#a" xlink:href="../c/s.svg#a"/></svg>
```

```asset path=r/b/s.svg
x
```

```asset path=r/c/s.svg
x
```

## Expect

- r/app/index.html:1 -> node:b
