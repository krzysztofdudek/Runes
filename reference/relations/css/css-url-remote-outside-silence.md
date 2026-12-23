---
id: css-url-remote-outside-silence
language: css
category: builtin
expectation: silence
cites: "CSS Values 4 §4.5"
---

## Rule

An address with a scheme or // is outside the repository.

## Files

```css path=r/app/m.css
.a { background: url(https://a.test/a.png), url(//a.test/b.png) }
```

## Expect

silence
r/app/m.css:1 answers absent outside
