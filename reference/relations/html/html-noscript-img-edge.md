---
id: html-noscript-img-edge
language: html
category: nested
expectation: edge
cites: "HTML 4.12.2"
---

## Rule

The page needs what `noscript` holds.

## Files

```html path=r/app/index.html
<noscript><img src="../b/x.png"></noscript>
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
