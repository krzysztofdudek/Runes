---
id: html-root-absolute-page-outside-vite-root-silence
language: html
category: trap
expectation: silence
cites: "Vite, shared options, root"
---

## Rule

Vite serves and builds no page outside its `root`, so its folders do not say what `/` starts at there. Another server may take another folder.

## Files

```javascript path=vite.config.js
export default { root: "web" };
```

```html path=other/index.html
<img src="/x.png">
```

```asset path=web/x.png owner=b
x
```

```asset path=web/public/x.png owner=c
x
```

## Expect

- silence
- other/index.html:1 answers absent unfollowed
