---
id: html-root-absolute-vite-public-wins-edge
language: html
category: trap
expectation: edge
cites: "Vite, assets"
---

## Rule

The public folder goes before the root.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=index.html
<img src="/x.png">
```

```asset path=public/x.png owner=b
x
```

```asset path=x.png owner=c
x
```

## Expect

- index.html:1 -> node:b
