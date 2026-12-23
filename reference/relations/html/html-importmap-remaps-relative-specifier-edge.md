---
id: html-importmap-remaps-relative-specifier-edge
language: html
category: trap
expectation: edge
cites: "HTML 8.1.5"
---

## Rule

The map also remaps a relative `import`, and no `src`.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"./a.js":"../b/a.js"}}</script>
<script type="module" src="./a.js"></script>
<script type="module">
import "./a.js";
</script>
```

```javascript path=r/app/a.js owner=own
export const a = 1;
```

```javascript path=r/b/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:own
- r/app/index.html:4 -> node:b
