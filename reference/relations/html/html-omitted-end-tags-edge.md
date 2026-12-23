---
id: html-omitted-end-tags-edge
language: html
category: nested
expectation: edge
cites: "HTML 13.1.2.4"
---

## Rule

End tags left out make the reader report an error over the whole page; its elements are read all the same.

## Files

```html path=r/app/index.html
<!DOCTYPE html><title>t</title><body class=a><p>x
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b
