---
id: html-base-in-svg-does-not-count-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.2.3, 13.2.6.5"
---

## Rule

A `<base>` inside `svg` or `math` is an element of that language and sets no base.

## Files

```html path=r/index.html
<svg><base href="c/"></base></svg>
<math><base href="d/"></base></math>
<img src="b/x.png">
```

```asset path=r/b/x.png
x
```

```asset path=r/c/b/x.png
x
```

```asset path=r/d/b/x.png
x
```

## Expect

- r/index.html:3 -> node:b
