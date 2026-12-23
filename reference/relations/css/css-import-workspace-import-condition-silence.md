---
id: css-import-workspace-import-condition-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 takes import, webpack 5.114.2 and Tailwind 4.3.5 style"
---

## Rule

Only Vite holds the condition import for a stylesheet.

## Files

```json path=packages/ui/package.json
{"name": "ui", "exports": {"import": "./i.css", "style": "./s.css"}}
```

```css path=packages/ui/i.css
.a { top: 0 }
```

```css path=packages/ui/s.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

silence
r/app/m.css:1 answers ambiguous packages/ui/i.css, packages/ui/s.css
