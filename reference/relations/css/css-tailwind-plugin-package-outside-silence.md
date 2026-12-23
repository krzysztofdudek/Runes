---
id: css-tailwind-plugin-package-outside-silence
language: css
category: builtin
expectation: silence
cites: "tailwindcss 4.3.5, compile.ts"
---

## Rule

`@plugin` with a bare name is a package.

## Files

```css path=r/app/m.css
@plugin "@tailwindcss/typography";
```

## Expect

silence
r/app/m.css:1 answers absent outside
