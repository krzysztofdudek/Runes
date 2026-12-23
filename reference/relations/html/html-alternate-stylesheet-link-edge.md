---
id: html-alternate-stylesheet-link-edge
language: html
category: import
expectation: edge
cites: "HTML 4.6.8, 4.6.8.23"
---

## Rule

The words of `rel` count whatever their case, so an alternate stylesheet is a stylesheet.

## Files

```html path=r/app/index.html
<link rel="ALTERNATE StyleSheet" href="../b/s.css" title="x">
```

```css path=r/b/s.css
.x { color: red; }
```

## Expect

- r/app/index.html:1 -> node:b
