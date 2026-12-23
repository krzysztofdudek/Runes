---
id: html-root-absolute-vite-root-from-dirname-edge
language: html
category: import
expectation: edge
cites: "Vite, shared options, root"
---

## Rule

`root` and `publicDir` written from `__dirname` count from the folder of the configuration.

## Files

```javascript path=vite.config.js
import path from "node:path";
export default { root: path.join(__dirname, "src/client"), publicDir: path.join(__dirname, "public") };
```

```html path=src/client/index.html
<img src="/x.png">
<script type="module" src="/a.js"></script>
```

```asset path=public/x.png owner=b
x
```

```asset path=src/client/public/x.png owner=d
x
```

```javascript path=src/client/a.js owner=c
export {};
```

## Expect

- src/client/index.html:1 -> node:b
- src/client/index.html:2 -> node:c
