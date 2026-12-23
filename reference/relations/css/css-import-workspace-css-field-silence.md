---
id: css-import-workspace-css-field-silence
language: css
category: trap
expectation: silence
cites: "css-loader 7.1.5 reads the css field first, and no other tool does"
---

## Rule

A css field that names another file than the style field has two answers.

## Files

```json path=packages/ui/package.json
{"name": "@acme/ui", "css": "w.css", "style": "ui.css"}
```

```css path=packages/ui/w.css
.a { top: 0 }
```

```css path=packages/ui/ui.css
.a { top: 0 }
```

```css path=packages/app/m.css
@import "@acme/ui";
```

## Expect

silence
packages/app/m.css:1 answers ambiguous packages/ui/ui.css, packages/ui/w.css
