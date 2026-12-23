---
id: html-vite-importmap-silence
language: html
category: trap
expectation: silence
cites: "Vite 8"
---

## Rule

Vite does not read the import map and the browser does.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=r/app/index.html
<script type="importmap">{"imports":{"m":"../b/m.js"}}</script>
<script type="module">
import "m";
</script>
```

```javascript path=r/b/m.js
export const a = 1;
```

## Expect

- silence
- r/app/index.html:3 answers absent unfollowed
