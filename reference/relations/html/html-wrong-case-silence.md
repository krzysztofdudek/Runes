---
id: html-wrong-case-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

A file is found only under the exact case of its name.

## Files

```html path=r/app/index.html
<img src="../b/X.PNG">
```

```asset path=r/b/x.png
x
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
