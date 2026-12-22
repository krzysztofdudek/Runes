---
id: html-duplicate-attribute-first-wins-edge
language: html
category: trap
expectation: edge
cites: "HTML 13.2.5.33"
---

## Rule

When an attribute stands twice, the first counts and the second names nothing.

## Files

```html path=r/app/index.html
<img src="../b/x.png" src="../c/x.png">
```

```asset path=r/b/x.png
x
```

```asset path=r/c/x.png
x
```

## Expect

- r/app/index.html:1 -> node:b
