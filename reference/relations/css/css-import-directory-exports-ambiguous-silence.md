---
id: css-import-directory-exports-ambiguous-silence
language: css
category: trap
expectation: silence
cites: "Vite 8.4.5 reads the exports of a folder, the other tools take the index"
---

## Rule

Only Vite reads the exports of a folder.

## Files

```json path=r/lib/package.json
{"exports": "./s.css"}
```

```css path=r/lib/s.css
.a { top: 0 }
```

```css path=r/lib/index.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "../lib";
```

## Expect

silence
r/app/m.css:1 answers ambiguous r/lib/index.css, r/lib/s.css
