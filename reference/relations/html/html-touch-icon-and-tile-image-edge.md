---
id: html-touch-icon-and-tile-image-edge
language: html
category: import
expectation: edge
cites: "html-loader 5.1.0, defaultSources"
---

## Rule

A touch icon and a tile image are files of the page.

## Files

```html path=r/app/index.html
<link rel="apple-touch-icon" href="../b/i.png">
<meta name="msapplication-TileImage" content="../b/t.png">
```

```asset path=r/b/i.png
x
```

```asset path=r/b/t.png
x
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:2 -> node:b
