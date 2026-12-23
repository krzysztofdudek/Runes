---
id: html-root-absolute-vite-public-dir-option-edge
language: html
category: import
expectation: edge
cites: "Vite, shared options, publicDir"
---

## Rule

`publicDir` of the configuration moves the public folder.

## Files

```javascript path=vite.config.js
export default { publicDir: "static" };
```

```html path=index.html
<img src="/x.png">
```

```asset path=static/x.png owner=b
x
```

```asset path=public/x.png owner=c
x
```

## Expect

- index.html:1 -> node:b
