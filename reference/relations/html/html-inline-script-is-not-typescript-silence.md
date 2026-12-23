---
id: html-inline-script-is-not-typescript-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.12.1"
---

## Rule

A script of another type is a block of data.

## Files

```html path=r/app/index.html
<script type="text/babel">import a from "../b/a.js"</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- silence
