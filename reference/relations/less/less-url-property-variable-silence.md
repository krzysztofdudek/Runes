---
id: less-url-property-variable-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

url($a) names what a property holds.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { a: "../img/a.png"; b: url($a) }
```

## Expect

silence
r/app/m.less:1 answers absent unfollowed
