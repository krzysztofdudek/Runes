---
id: html-importmap-exact-key-edge
language: html
category: import
expectation: edge
cites: "HTML 8.1.5.2"
---

## Rule

A key of the import map names the file of its value.

## Files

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

- r/app/index.html:3 -> node:b
