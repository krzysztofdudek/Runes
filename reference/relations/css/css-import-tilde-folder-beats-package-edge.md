---
id: css-import-tilde-folder-beats-package-edge
language: css
category: trap
expectation: edge
cites: "css-loader 7.1.5"
---

## Rule

css-loader looks beside the sheet before the packages, after a ~ too.

## Files

```json path=packages/ui/package.json
{"name": "ui"}
```

```css path=packages/ui/a.css
.a { top: 0 }
```

```css path=r/app/ui/a.css owner=beside
.a { top: 0 }
```

```css path=r/app/m.css
@import "~ui/a.css";
```

## Expect

r/app/m.css:1 -> node:beside
