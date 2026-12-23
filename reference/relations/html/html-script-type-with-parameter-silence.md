---
id: html-script-type-with-parameter-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.12.1.2"
---

## Rule

A type with a parameter is no JavaScript type.

## Files

```html path=r/app/index.html
<script type="text/javascript; charset=utf-8" src="../b/a.js"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
