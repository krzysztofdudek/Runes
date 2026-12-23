---
id: html-less-than-before-space-silence
language: html
category: trap
expectation: silence
cites: "HTML 13.2.5.6"
---

## Rule

`<` that no letter follows is text, though the reader reads a tag there.

## Files

```html path=r/app/index.html
<p>a < img src=../b/x.png></p>
```

```asset path=r/b/x.png
x
```

## Expect

- silence
