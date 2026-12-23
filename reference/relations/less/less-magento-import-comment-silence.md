---
id: less-magento-import-comment-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

A spelling that looks like another: the file Less, webpack and Vite take decides.

## Files

```less path=app/m.less
//@magento_import 'a.less';
```

```less path=app/a.less
.a { top: 0 }
```

## Expect

silence
