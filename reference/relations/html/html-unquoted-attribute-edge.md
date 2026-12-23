---
id: html-unquoted-attribute-edge
language: html
category: import
expectation: edge
cites: "HTML 13.1.2.3"
---

## Rule

A value without quotes is a value.

## Files

```html path=r/app/index.html
<img src=../b/x.png alt=x>
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
