---
id: css-import-cycle-edge
language: css
category: import
expectation: edge
cites: "CSS Cascade 5 §2"
---

## Rule

Two sheets that import each other depend on each other.

## Files

```css path=r/a/a.css
@import "../b/b.css";
```

```css path=r/b/b.css
@import "../a/a.css";
```

## Expect

r/a/a.css:1 -> node:b
r/b/b.css:1 -> node:a
