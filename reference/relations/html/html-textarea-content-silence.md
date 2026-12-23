---
id: html-textarea-content-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.2"
---

## Rule

A `textarea` holds text.

## Files

```html path=r/app/index.html
<textarea><img src="../b/x.png"></textarea>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
