---
id: less-import-theme-choice-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
@import "ui-variables";
```

```less path=t1/ui-variables.less
.a { top: 0 }
```

```less path=t2/ui-variables.less
.a { top: 0 }
```

## Expect

silence
app/m.less:1 answers absent unfollowed
