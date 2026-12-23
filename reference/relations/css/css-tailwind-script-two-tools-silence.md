---
id: css-tailwind-script-two-tools-silence
language: css
category: trap
expectation: silence
cites: "tailwindcss 4.3.5, its command and its Vite plugin, run"
---

## Rule

Without an ending the command of Tailwind takes `tw.js` and its Vite plugin `tw.mjs`, so the sheet names neither.

## Files

```javascript path=r/conf/tw.js
export default {};
```

```javascript path=r/conf/tw.mjs
export default {};
```

```css path=r/app/m.css
@config "../conf/tw";
```

## Expect

silence
r/app/m.css:1 answers ambiguous r/conf/tw.js, r/conf/tw.mjs
