---
id: css-import-http-outside-silence
language: css
category: builtin
expectation: silence
cites: "CSS Values 4 §4.5"
---

## Rule

An address with a scheme or with `//` leads outside the repository.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "https://a.test/x.css"; @import url(//a.test/y.css);
```

## Expect

silence
r/app/m.css:1 answers absent outside
