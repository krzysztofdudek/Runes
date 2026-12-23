---
id: css-url-source-map-comment-silence
language: css
category: trap
expectation: silence
cites: "CSS Syntax 3 §4.3.2"
---

## Rule

A source map is named in a comment.

## Files

```asset path=r/app/m.css.map
x
```

```css path=r/app/m.css
.a { top: 0 }
/*# sourceMappingURL=m.css.map */
```

## Expect

silence
