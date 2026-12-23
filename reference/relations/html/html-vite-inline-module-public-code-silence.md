---
id: html-vite-inline-module-public-code-silence
language: html
category: trap
expectation: silence
cites: "Vite 8"
---

## Rule

Vite's build refuses an `import` of code that only the public folder holds.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=app/index.html
<script type="module">
import "/t.js";
</script>
```

```javascript path=public/t.js owner=b
export const a = 1;
```

## Expect

- silence
- app/index.html:2 answers absent unfollowed
