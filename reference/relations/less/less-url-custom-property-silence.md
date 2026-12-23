---
id: less-url-custom-property-silence
language: less
category: dynamic
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A relative address in a custom property names one file to the browser and another to the bundlers.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
.x { --x: url(../img/a.png) }
```

## Expect

silence
r/app/m.less:1 answers absent unfollowed
