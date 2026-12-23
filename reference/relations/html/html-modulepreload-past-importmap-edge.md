---
id: html-modulepreload-past-importmap-edge
language: html
category: trap
expectation: edge
cites: "HTML 4.6.8.12"
---

## Rule

The address of a `modulepreload` is one of the page: no import map is asked.

## Files

```html path=r/app/index.html
<script type="importmap">{"imports":{"./a.js":"../c/a.js"}}</script>
<link rel="modulepreload" href="./a.js">
```

```javascript path=r/app/a.js owner=own
export const a = 1;
```

```javascript path=r/c/a.js
export const a = 1;
```

## Expect

- r/app/index.html:2 -> node:own
