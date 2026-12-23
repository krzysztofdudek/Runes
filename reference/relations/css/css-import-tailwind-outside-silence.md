---
id: css-import-tailwind-outside-silence
language: css
category: builtin
expectation: silence
cites: "Tailwind 4.3.5"
---

## Rule

tailwindcss is always the package, though a file of that name stands beside.

## Files

```css path=r/app/tailwindcss.css
.a { top: 0 }
```

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/x/m.css
@import "tailwindcss" prefix(tw);
```

```css path=r/x/tailwindcss.css
.a { top: 0 }
```

## Expect

silence
r/x/m.css:1 answers absent outside
