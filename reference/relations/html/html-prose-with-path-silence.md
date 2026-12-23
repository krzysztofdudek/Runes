---
id: html-prose-with-path-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.3"
---

## Rule

A path written in text is text.

## Files

```html path=r/app/index.html
<p>See ../b/a.js and src="../b/a.js"</p>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
