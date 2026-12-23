---
id: html-importmap-second-map-keeps-first-edge
language: html
category: trap
expectation: edge
cites: "HTML 8.1.5.2"
---

## Rule

When two maps hold a key, the first wins.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"m":"../b/m.js"}}</script>
<script type="importmap">{"imports":{"m":"../c/m.js"}}</script>
<script type="module">
import "m";
</script>
```

```javascript path=r/b/m.js
export const a = 1;
```

```javascript path=r/c/m.js
export const a = 1;
```

## Expect

- r/app/index.html:4 -> node:b
