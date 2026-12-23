---
id: html-inline-module-bare-import-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5"
---

## Rule

Without an import map a name is no path.

## Files

```html path=r/app/index.html
<script type="module">
import "b/a.js";
</script>
```

```javascript path=r/app/b/a.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:2 answers absent outside
