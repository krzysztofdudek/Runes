---
id: html-iframe-embed-object-edge
language: html
category: import
expectation: edge
cites: "HTML 4.8.5-4.8.7"
---

## Rule

A frame and an embedded object load the file they name.

## Files

```html path=r/app/index.html
<iframe src="../b/f.html"></iframe>
<embed src="../b/d.pdf">
<object data="../b/d.pdf"></object>
```

```html path=r/b/f.html
<p>x</p>
```

```asset path=r/b/d.pdf
x
```

## Expect

- r/app/index.html:1 -> node:b
- r/app/index.html:2 -> node:b
- r/app/index.html:3 -> node:b
