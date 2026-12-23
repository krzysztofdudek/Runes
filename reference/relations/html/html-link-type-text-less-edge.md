---
id: html-link-type-text-less-edge
language: html
category: import
expectation: edge
cites: "docs/languages/less.md, Less in other files; docs/languages/html.md, What is a use"
---

## Rule

A stylesheet link with the `type` `text/less` loads its `href`.

## Files

```html path=r/app/index.html
<link rel="stylesheet" type="text/less" href="../b/s.less">
```

```less path=r/b/s.less
.x { color: red; }
```

## Expect

- r/app/index.html:1 -> node:b
