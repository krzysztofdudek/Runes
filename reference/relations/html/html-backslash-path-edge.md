---
id: html-backslash-path-edge
language: html
category: import
expectation: edge
cites: "URL Standard 4.4, relative state"
---

## Rule

In an address `\` reads as `/`.

## Files

```html path=r/app/index.html
<img src="..\b\x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
