---
id: html-windows-drive-path-silence
language: html
category: trap
expectation: silence
cites: "URL Standard 4.4, scheme state"
---

## Rule

`C:` at the start of an address is a scheme, so it leads outside the repository.

## Files

```html path=r/app/index.html
<img src="C:\b\x.png">
```

## Expect

- silence
- r/app/index.html:1 answers absent outside
