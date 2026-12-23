---
id: html-misnested-table-link-edge
language: html
category: nested
expectation: edge
cites: "HTML 13.2.6.1"
---

## Rule

An image written in a table outside its cells is still loaded.

## Files

```html path=r/app/index.html
<table><img src="../b/x.png"><tr><td>a</table>
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
