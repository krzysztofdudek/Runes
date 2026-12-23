---
id: html-og-image-relative-edge
language: html
category: import
expectation: edge
cites: "Open Graph protocol"
---

## Rule

A preview image of the page is a file the page needs.

## Files

```html path=r/app/index.html
<meta property="og:image" content="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
