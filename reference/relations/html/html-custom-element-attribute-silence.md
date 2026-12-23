---
id: html-custom-element-attribute-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.13.3"
---

## Rule

The author of a custom element gives its attributes their meaning.

## Files

```html path=r/app/index.html
<x-img src="../b/x.png"></x-img>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
