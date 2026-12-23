---
id: css-import-tilde-slash-root-edge
language: css
category: import
expectation: edge
cites: "Parcel documentation; webpack 5.114.2"
---

## Rule

~/ starts where / does.

## Files

```json path=package.json
{}
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/m.css
@import "~/styles/a.css";
```

## Expect

src/m.css:1 -> node:styles
