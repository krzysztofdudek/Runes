---
id: css-tailwind-source-glob-silence
language: css
category: dynamic
expectation: silence
cites: "tailwindcss 4.3.5, index.ts"
---

## Rule

`@source` names a set of files by a pattern, not a file.

## Files

```ts path=r/b/x.ts
export default {};
```

```css path=r/app/m.css
@source "../b/**/*.ts";
@source not "../b/x.ts";
@source inline("{hover:,}flex");
```

## Expect

silence
