---
id: less-composes-escaped-string-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

No tool loads an address that `composes` takes from a string behind `~`: Less writes it without quotes.

## Files

```css path=r/lib/b.module.css
.y { color: red }
```

```less path=r/app/a.module.less
.x { composes: y from ~"../lib/b.module.css"; }
```

## Expect

silence
