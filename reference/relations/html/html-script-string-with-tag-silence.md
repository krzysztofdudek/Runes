---
id: html-script-string-with-tag-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.1.2.6"
---

## Rule

A tag inside a string of a script is no element.

## Files

```html path=r/app/index.html
<script>x('<img src="../b/x.png">')</script>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
