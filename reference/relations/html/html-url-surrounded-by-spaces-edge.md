---
id: html-url-surrounded-by-spaces-edge
language: html
category: import
expectation: edge
cites: "HTML 2.4.1; URL Standard 4.4"
---

## Rule

White space at the ends of an address is no part of it.

## Files

```html path=r/app/index.html
<img src=" ../b/x.png ">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
