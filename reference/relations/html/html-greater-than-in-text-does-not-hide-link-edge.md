---
id: html-greater-than-in-text-does-not-hide-link-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.1.2"
---

## Rule

`>` and `&` in text hide nothing that follows.

## Files

```html path=r/app/index.html
<p>a > b & c</p>
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b
