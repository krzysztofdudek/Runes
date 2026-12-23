---
id: css-import-unreadable-alias-unfollowed-silence
language: css
category: dynamic
expectation: silence
cites: "Vite 8.4.5"
---

## Rule

An alias that is worked out in code may take any address.

## Files

```ts path=vite.config.ts
export default { resolve: { alias: makeAliases() } };
```

```css path=r/app/m.css
@import "~x/a.css";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
