---
id: html-vite-public-page-stops-at-site-start-edge
language: html
category: import
expectation: edge
cites: "Vite 8"
---

## Rule

A page of the public folder stands on the site as it is written, and there a `..` stops at the start.

## Files

```javascript path=vite.config.js
export default {};
```

```html path=public/p/index.html
<img src="../../x.svg">
```

```asset path=public/x.svg owner=b
x
```

```asset path=x.svg owner=c
x
```

## Expect

- public/p/index.html:1 -> node:b
