---
id: html-crlf-and-lone-cr-lines-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.1.3.1"
---

## Rule

A lone CR ends a line.

## Files

```html path=r/app/index.html eol=cr
<p>a</p>
<p>b</p>
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:3 -> node:b
