---
id: html-percent-encoded-path-edge
language: html
category: import
expectation: edge
cites: "URL Standard 4.4"
---

## Rule

`%20` in an address is a space of the file's name.

## Files

```html path=r/app/index.html
<img src="../b/a%20b.png">
```

```asset path="r/b/a b.png"
x
```

## Expect

- r/app/index.html:1 -> node:b
