---
id: css-import-folder-vs-package-silence
language: css
category: trap
expectation: silence
cites: "Tailwind 4.3.5 takes the package, the other tools the folder"
---

## Rule

A folder beside the sheet and a package of the same name have two answers.

## Files

```css path=r/app/ui/a.css
.a { top: 0 }
```

```json path=packages/ui/package.json
{"name": "ui"}
```

```css path=packages/ui/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui/a.css";
```

## Expect

silence
r/app/m.css:1 answers ambiguous packages/ui/a.css, r/app/ui/a.css
