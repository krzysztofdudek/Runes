---
id: html-comment-closed-by-bang-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.2.5.52"
---

## Rule

`--!>` closes a comment.

## Files

```html path=r/app/index.html
<!-- a --!>
<img src="../b/x.png">
<!-- b -->
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b
