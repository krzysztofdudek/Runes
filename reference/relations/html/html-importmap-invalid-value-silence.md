---
id: html-importmap-invalid-value-silence
language: html
category: trap
expectation: silence
cites: "HTML 8.1.5.3"
---

## Rule

A value without `./` blocks its key.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"m":"b/m.js"}}</script>
<script type="module">
import "m";
</script>
```

```javascript path=r/app/b/m.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:3 answers absent unfollowed
