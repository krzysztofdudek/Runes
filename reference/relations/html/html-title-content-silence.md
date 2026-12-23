---
id: html-title-content-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.2"
---

## Rule

A `title` holds text.

## Files

```html path=r/app/index.html
<title><img src="../b/x.png"></title>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
