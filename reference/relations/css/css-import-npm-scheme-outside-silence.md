---
id: css-import-npm-scheme-outside-silence
language: css
category: builtin
expectation: silence
cites: "Parcel documentation, npm: specifiers"
---

## Rule

npm: names a package.

## Files

```css path=r/app/m.css
@import "npm:bootstrap/dist/css/bootstrap.css";
```

## Expect

silence
r/app/m.css:1 answers absent outside
