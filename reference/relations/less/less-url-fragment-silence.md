---
id: less-url-fragment-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

url(#grad) names an element, even where a file of that name stands beside the sheet.

## Files

```asset path=r/app/#grad
x
```

```less path=r/app/m.less
.x { fill: url(#grad) }
```

## Expect

silence
