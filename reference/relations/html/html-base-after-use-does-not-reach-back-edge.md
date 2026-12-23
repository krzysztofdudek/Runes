---
id: html-base-after-use-does-not-reach-back-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.2.3"
---

## Rule

An address written before the `<base>` was loaded before there was one, so it counts from the page.

## Files

```html path=r/index.html
<img src="c/x.png">
<base href="b/">
```

```asset path=r/c/x.png
x
```

```asset path=r/b/c/x.png
x
```

## Expect

- r/index.html:1 -> node:c
