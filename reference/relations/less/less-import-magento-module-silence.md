---
id: less-import-magento-module-silence
language: less
category: builtin
expectation: silence
cites: "docs/languages/less.md, Which file Less loads"
---

## Rule

Nothing of the repository is named.

## Files

```less path=app/m.less
@import 'Magento_Theme::a.less';
```

## Expect

silence
app/m.less:1 answers absent unfollowed
