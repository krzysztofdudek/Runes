---
id: less-url-data-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

The content of a data: address is in the address.

## Files

```less path=r/app/m.less
.x { a: url(data:image/png;base64,AA==) }
```

## Expect

silence
