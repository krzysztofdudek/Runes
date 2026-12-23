---
id: html-conditional-comment-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.6"
---

## Rule

A conditional comment is a comment.

## Files

```html path=r/app/index.html
<!--[if IE]><script src="../b/a.js"></script><![endif]-->
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
