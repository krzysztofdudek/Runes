---
id: html-base-target-only-does-not-count-edge
language: html
category: trap
expectation: edge
cites: "HTML 2.4.3"
---

## Rule

A `<base>` with no `href` sets no base.

## Files

```html path=r/index.html
<base target="_blank">
<base href="b/">
<img src="x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/index.html:3 -> node:b
