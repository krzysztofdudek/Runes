---
id: html-iframe-content-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.6.4.7"
---

## Rule

What stands inside an `iframe` is text.

## Files

```html path=r/app/index.html
<iframe><img src="../b/x.png"></iframe>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
