---
id: css-namespace-url-silence
language: css
category: trap
expectation: silence
cites: "CSS Namespaces 3 §2.1"
---

## Rule

The url() of @namespace is a name, not a file.

## Files

```css path=r/app/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@namespace svg url(a.css);
```

## Expect

silence
