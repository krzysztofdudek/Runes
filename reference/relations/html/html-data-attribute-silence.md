---
id: html-data-attribute-silence
language: html
category: trap
expectation: silence
cites: "HTML 3.2.6.6"
---

## Rule

`data-src` means what a script makes of it.

## Files

```html path=r/app/index.html
<img data-src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- silence
