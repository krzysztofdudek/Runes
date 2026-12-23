---
id: html-root-absolute-vite-public-edge
language: html
category: import
expectation: edge
cites: "Vite, assets"
---

## Rule

In a Vite project `/x.png` is served from the public folder.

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

## Expect

- index.html:1 -> node:b
