---
id: html-query-and-fragment-stripped-edge
language: html
category: import
expectation: edge
cites: "URL Standard 4.4"
---

## Rule

`?` and `#` end the name of the file.

## Files

```html path=r/app/index.html
<script src="../b/a.js?v=1#x"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:1 -> node:b
