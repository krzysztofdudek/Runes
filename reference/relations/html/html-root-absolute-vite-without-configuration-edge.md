---
id: html-root-absolute-vite-without-configuration-edge
language: html
category: import
expectation: edge
cites: "Vite, getting started"
---

## Rule

A `package.json` that names `vite` makes its folder a Vite project without a configuration.

## Files

```json path=app/package.json
{ "devDependencies": { "vite": "^8.0.0" } }
```

```html path=app/index.html
<img src="/x.png">
```

```asset path=app/public/x.png owner=b
x
```

```asset path=public/x.png owner=c
x
```

## Expect

- app/index.html:1 -> node:b
