---
id: html-inline-module-no-extension-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5"
---

## Rule

A browser adds no ending.

## Files

```html path=r/app/index.html
<script type="module">
import "../b/a";
</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:2 answers absent unfollowed
