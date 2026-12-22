---
id: css-import-escapes-repo-root-silence
language: css
category: trap
expectation: silence
cites: "CSS Values 4 §4.5.1"
---

## Rule

A path that climbs out of the repository leads outside.

## Files

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../../../x.css";
```

## Expect

silence
r/app/m.css:1 answers absent outside
