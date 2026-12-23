---
id: html-root-absolute-computed-vite-root-silence
language: html
category: dynamic
expectation: silence
cites: "Vite, shared options, root"
---

## Rule

A `root` computed at run time is not read.

## Files

```javascript path=vite.config.js
export default { root: process.env.R };
```

```html path=index.html
<img src="/x.png">
```

```asset path=x.png
x
```

## Expect

- silence
- index.html:1 answers absent unfollowed
