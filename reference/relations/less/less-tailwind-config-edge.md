---
id: less-tailwind-config-edge
language: less
category: import
expectation: edge
cites: "docs/languages/less.md, What is a use"
---

## Rule

`@config` names a script beside the sheet.

## Files

```javascript path=r/conf/tw.js
export default {};
```

```less path=r/app/m.less
@config "../conf/tw.js";
```

## Expect

r/app/m.less:1 -> node:conf
