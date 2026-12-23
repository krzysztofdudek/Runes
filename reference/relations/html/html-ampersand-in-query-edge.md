---
id: html-ampersand-in-query-edge
language: html
category: import
expectation: edge
cites: "HTML 13.2.5.78"
---

## Rule

`&amp;` in a query is an `&`, and the query is no part of the file's name.

## Files

```html path=r/app/index.html
<script src="../b/a.js?x=1&amp;copy=2"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b
