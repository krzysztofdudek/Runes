---
id: html-template-content-edge
language: html
category: nested
expectation: edge
cites: "HTML 4.12.3"
---

## Rule

The page needs what a `template` holds.

## Files

```html path=r/app/index.html
<template><img src="../b/x.png"></template>
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
