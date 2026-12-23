---
id: html-unclosed-comment-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.5.45"
---

## Rule

A comment nobody closed lasts to the end of the file.

## Files

```html path=r/app/index.html
<p>a</p><!-- b
<img src="../b/x.png">
```

```asset path=r/b/x.png
x
```

## Expect

- silence
