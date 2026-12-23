---
id: less-url-in-selector-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A url() in a selector loads nothing.

## Files

```asset path=r/img/a.png
x
```

```less path=r/app/m.less
a[href="url(../img/a.png)"], b[href^=url] { top: 0 }
.x:extend(.y) { top: 0 }
@media (min-width: url(../img/a.png)) { .z { top: 0 } }
```

## Expect

silence
