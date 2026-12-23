---
id: html-comment-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.6"
---

## Rule

A comment holds no elements.

## Files

```html path=r/app/index.html
<!-- <script src="../b/a.js"></script> -->
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
