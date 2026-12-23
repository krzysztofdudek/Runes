---
id: html-abrupt-comment-then-img-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.2.5.43"
---

## Rule

`<!-->` is a whole comment.

## Files

```html path=r/app/index.html
<!-->
<img src="../b/x.png">
<!-- a -->
```

```asset path=r/b/x.png
x
```

## Expect

- r/app/index.html:2 -> node:b
