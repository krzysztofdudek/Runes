---
id: html-importmap-prefix-longest-edge
language: html
category: import
expectation: edge
cites: "HTML 8.1.5.3"
---

## Rule

Of the keys that end in `/`, the longest wins.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"m/":"../c/","m/x/":"../b/"}}</script>
<script type="module">
import "m/x/a.js";
</script>
```

```javascript path=r/b/a.js
export const a = 1;
```

```javascript path=r/c/x/a.js
export const a = 1;
```

## Expect

- r/app/index.html:3 -> node:b
