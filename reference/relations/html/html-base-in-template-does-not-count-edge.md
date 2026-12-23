---
id: html-base-in-template-does-not-count-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.12.3"
---

## Rule

A `<base>` inside a `<template>` is not the base of the page.

## Files

```html path=r/index.html
<template><base href="c/"></template>
<img src="b/x.png">
```

```asset path=r/b/x.png
x
```

```asset path=r/c/b/x.png
x
```

## Expect

- r/index.html:2 -> node:b
