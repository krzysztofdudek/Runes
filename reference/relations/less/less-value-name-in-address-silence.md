---
id: less-value-name-in-address-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A tool puts the value of a name of `@value` wherever the word stands, in an address too.

## Files

```css path=r/lib/c.css
.y { color: red }
```

```asset path=r/img/c.png
x
```

```less path=r/app/m.module.less
@value c: 1;
.x { composes: y from "../lib/c.css"; background: url(../img/c.png) }
```

## Expect

silence
