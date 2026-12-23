---
id: html-vite-alias-from-site-root-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

An alias whose key starts with `/` goes before the root of the project, for a module and for an `import`.

## Files

```javascript path=vite.config.js
export default { resolve: { alias: { "/src": "/lib" } } };
```

```html path=index.html
<script type="module" src="/src/a.js"></script>
<script type="module">
import "/src/a.js";
</script>
```

```javascript path=lib/a.js owner=b
export const a = 1;
```

```javascript path=src/a.js owner=c
export const a = 1;
```

## Expect

- index.html:1 -> node:b
- index.html:3 -> node:b
