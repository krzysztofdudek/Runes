---
id: html-preconnect-and-dns-prefetch-silence
language: html
category: builtin
expectation: silence
cites: "HTML 4.6.8.5, 4.6.8.18"
---

## Rule

`preconnect` and `dns-prefetch` load nothing, so their address is no use.

## Files

```html path=r/app/index.html
<link rel="preconnect" href="https://x.y">
<link rel="dns-prefetch" href="//x.y">
```

## Expect

- silence
