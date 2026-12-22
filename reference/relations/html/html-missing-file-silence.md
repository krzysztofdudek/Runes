---
id: html-missing-file-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4"
---

## Rule

An address of a file that is not there gives no edge.

## Files

```html path=r/app/index.html
<img src="../b/none.png">
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
