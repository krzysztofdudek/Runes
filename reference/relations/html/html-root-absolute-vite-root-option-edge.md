---
id: html-root-absolute-vite-root-option-edge
language: html
category: import
expectation: edge
cites: "Vite, shared options, root"
---

## Rule

`root` of the configuration moves what `/` starts at.

## Files

```javascript path=vite.config.js
export default { root: "web" };
```

```html path=web/index.html
<script type="module" src="/a.js"></script>
```

```javascript path=web/a.js owner=b
export {};
```

```javascript path=a.js owner=c
export {};
```

## Expect

- web/index.html:1 -> node:b
