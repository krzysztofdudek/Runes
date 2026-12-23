---
id: html-text-template-script-silence
language: html
category: trap
expectation: silence
cites: "HTML 4.12.1"
---

## Rule

A script of another type holds data, not elements.

## Files

```html path=r/app/index.html
<script type="text/template"><img src="../b/x.png"></script>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
