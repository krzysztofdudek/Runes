---
id: css-import-workspace-style-not-built-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5, webpack 5.114.2"
---

## Rule

The tools take m.css while dist/ui.css is missing, and dist/ui.css once it is built.

## Files

```json path=packages/ui/package.json
{"name": "ui", "style": "dist/ui.css", "main": "m.css"}
```

```css path=packages/ui/m.css
.a { top: 0 }
```

```css path=packages/ui/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
