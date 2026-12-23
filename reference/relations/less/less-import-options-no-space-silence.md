---
id: less-import-options-no-space-silence
language: less
category: trap
expectation: silence
cites: "docs/languages/less.md, What is a use"
---

## Rule

Without white space after the word Less writes the options out, which is no CSS, so no tool takes the file.

## Files

```less path=app/m.less
@import(less)"../lib/a.css";
@import(css) url(../lib/a.css);
```

```css path=lib/a.css
.a { top: 0 }
```

## Expect

silence
