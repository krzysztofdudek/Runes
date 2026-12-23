---
id: less-import-folder-main-script-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

webpack and Vite would load the script as if it were Less.

## Files

```less path=app/m.less
@import "../lib";
```

```json path=lib/package.json
{ "main": "a.js" }
```

```javascript path=lib/a.js
export const a = 1;
```

```less path=lib/index.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed
