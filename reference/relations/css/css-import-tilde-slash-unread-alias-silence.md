---
id: css-import-tilde-slash-unread-alias-silence
language: css
category: dynamic
expectation: silence
cites: "Vite 8.4.5"
---

## Rule

To Vite ~/ is what an alias makes of it, and this one is not read.

## Files

```ts path=vite.config.ts
import path from 'node:path';
export default { resolve: { alias: { '~/': `${path.resolve(__dirname, 'src')}/` } } };
```

```css path=styles/a.css
.a { top: 0 }
```

```css path=src/styles/a.css owner=aliased
.a { top: 0 }
```

```css path=r/app/m.css
@import "~/styles/a.css";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
