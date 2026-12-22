---
id: html-srcset-two-candidates-edge
language: html
category: import
expectation: edge
cites: "HTML 4.8.4.3.10"
---

## Rule

Each image candidate of a `srcset` names a file of its own, so two candidates give two uses.

## Files

```html path=r/app/index.html
<img srcset="../b/x.png 1x, ../c/y.png 2x">
```

```asset path=r/b/x.png
x
```

```asset path=r/c/y.png
x
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:1 -> node:c
