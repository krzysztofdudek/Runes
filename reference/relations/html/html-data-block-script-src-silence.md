---
id: html-data-block-script-src-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.12.1"
---

## Rule

The `src` of a data block loads nothing.

## Files

```html path=r/app/index.html
<script type="text/plain" src="../b/a.js"></script>
```

```js path=r/b/a.js
export const a = 1;
```

## Expect

- silence
