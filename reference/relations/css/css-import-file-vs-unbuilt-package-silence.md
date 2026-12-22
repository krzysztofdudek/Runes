---
id: css-import-file-vs-unbuilt-package-silence
language: css
category: trap
expectation: silence
cites: "Tailwind 4.3.5 takes the package once it is built, the other tools the file"
---

## Rule

The package names a stylesheet that is not in the repository, as one a build writes.

## Files

```json path=packages/ui/package.json
{"name": "ui", "style": "dist/ui.css"}
```

```css path=r/app/ui.css
.a { top: 0 }
```

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "ui";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
