---
id: html-link-type-text-x-less-edge
language: html
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files; docs/languages/html.md, What is a use"
---

## Rule

A stylesheet link with the `type` `text/x-less` loads its `href`.

## Files

```html path=r/app/index.html
<link rel="stylesheet" type="text/x-less" href="../b/s.less">
```

```less path=r/b/s.less
.x { color: red; }
```

## Expect

- r/app/index.html:1 -> node:b
