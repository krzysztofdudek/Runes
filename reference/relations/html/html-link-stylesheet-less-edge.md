---
id: html-link-stylesheet-less-edge
language: html
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files; docs/languages/html.md, What is a use"
---

## Rule

`rel="stylesheet/less"` loads its `href`, with any `type`.

## Files

```html path=r/app/index.html
<link rel="stylesheet/less" href="../b/s.less" type="text/css">
```

```less path=r/b/s.less
.x { color: red; }
```

## Expect

- r/app/index.html:1 -> node:b
