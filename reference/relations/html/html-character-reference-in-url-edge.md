---
id: html-character-reference-in-url-edge
language: html
category: import
expectation: edge
cites: "HTML 13.2.5.36"
---

## Rule

A character reference is read before the address is: `&#108;` is `l`.

## Files

```html path=r/app/index.html
<img src="../b/re&#108;.png">
```

```asset path=r/b/rel.png
x
```

## Expect

- r/app/index.html:1 -> node:b
