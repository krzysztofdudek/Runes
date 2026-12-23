---
id: html-style-element-import-and-url-edge
language: html
category: nested
expectation: edge
cites: "CSS Cascade, @import; CSS Values, url()"
---

## Rule

A `<style>` of a page loads what its `@import` and its `url()` name, from the folder of the page, on the page's own lines.

## Files

```html path=r/app/index.html
<style>
@import "../b/s.css";
p { background: url(../c/x.png) }
</style>
```

```css path=r/b/s.css
p { color: red }
```

```asset path=r/c/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b
- r/app/index.html:3 -> node:c
