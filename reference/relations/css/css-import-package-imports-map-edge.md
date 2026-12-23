---
id: css-import-package-imports-map-edge
language: css
category: import
expectation: edge
cites: "Tailwind 4.3.5, Node package imports"
---

## Rule

A # address reads the imports of the nearest package.json.

## Files

```json path=package.json
{"imports": {"#x.css": "./base/a.css"}}
```

```css path=base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "#x.css";
```

## Expect

r/app/m.css:1 -> node:base
