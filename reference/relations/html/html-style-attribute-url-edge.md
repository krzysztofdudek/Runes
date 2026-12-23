---
id: html-style-attribute-url-edge
language: html
category: nested
expectation: edge
cites: "HTML 3.2.6.5"
---

## Rule

A `style` attribute loads what its `url()` names, after its character references are read.

## Files

```html path=r/app/index.html
<p style="background:url(&quot;../b/x.png&quot;)">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
