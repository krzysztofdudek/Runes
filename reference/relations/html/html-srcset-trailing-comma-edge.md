---
id: html-srcset-trailing-comma-edge
language: html
category: import
expectation: edge
cites: "HTML 4.8.4.3.10"
---

## Rule

Commas at the end of an address are dropped from it.

## Files

```html path=r/app/index.html
<img srcset="../b/x.png,">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
