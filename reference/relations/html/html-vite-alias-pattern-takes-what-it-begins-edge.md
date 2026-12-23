---
id: html-vite-alias-pattern-takes-what-it-begins-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

An alias whose key is a pattern takes the addresses that begin with the plain characters after its `^`, and no others.

## Files

```javascript path=vite.config.js
export default { resolve: { alias: [{ find: /^part/, replacement: "/lib" }] } };
```

```html path=app/index.html
<script type="module" src="part/a.js"></script>
<script type="module" src="./main.js"></script>
```

```javascript path=app/part/a.js owner=b
export const a = 1;
```

```javascript path=app/main.js owner=c
export const a = 1;
```

```javascript path=package.json
{"devDependencies":{"vite":"8"}}
```

## Expect

- app/index.html:2 -> node:c
