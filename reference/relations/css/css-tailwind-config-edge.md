---
id: css-tailwind-config-edge
language: css
category: import
expectation: edge
cites: "tailwindcss 4.3.5, run"
---

## Rule

`@config` names a script beside the sheet.

## Files

```javascript path=r/conf/tw.js
export default {};
```

```css path=r/app/m.css
@config "../conf/tw.js";
```

## Expect

r/app/m.css:1 -> node:conf
