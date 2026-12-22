---
id: html-preload-imagesrcset-edge
language: html
category: import
expectation: edge
cites: "HTML 4.2.4"
---

## Rule

A preload loads every address of its `imagesrcset`.

## Files

```html path=r/app/index.html
<link rel="preload" as="image" imagesrcset="../b/x.png 1x, ../b/y.png 2x">
```

```asset path=r/b/x.png
x
```

```asset path=r/b/y.png
x
```

## Expect

- r/app/index.html:1 -> node:b
