---
id: html-self-closed-iframe-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.6.4.7"
---

## Rule

`/>` closes no element of HTML, so what follows `<iframe />` is its text up to an `</iframe>` or the end of the page.

## Files

```html path=r/app/index.html
<iframe />
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- silence
