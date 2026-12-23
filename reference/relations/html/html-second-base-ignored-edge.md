---
id: html-second-base-ignored-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.2.3"
---

## Rule

The first `<base>` with an `href` counts.

## Files

```html path=r/index.html
<base href="b/">
<base href="c/">
<img src="x.png">
```

```asset path=r/b/x.png
x
```

```asset path=r/c/x.png
x
```

## Expect

- r/index.html:3 -> node:b
