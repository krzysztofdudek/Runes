---
id: html-path-above-repository-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4, path state"
---

## Rule

A path that climbs out of the repository is outside it.

## Files

```html path=index.html
<img src="../../x.png">
```

## Expect

- silence
- index.html:1 answers absent outside
