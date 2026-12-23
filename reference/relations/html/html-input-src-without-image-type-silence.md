---
id: html-input-src-without-image-type-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.10.5.1.19"
---

## Rule

Only an image button loads its `src`.

## Files

```html path=r/app/index.html
<input type="text" src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- silence
