---
id: css-import-file-vs-dependency-silence
language: css
category: trap
expectation: silence
cites: "Tailwind 4.3.5 takes the package, the other tools the file"
---

## Rule

A bare name that is both a file beside the sheet and a declared dependency is not followed.

## Files

```json path=package.json
{"dependencies": {"clash": "^1.0.0"}}
```

```css path=r/app/clash.css
.a { top: 0 }
```

```css path=r/base/a.css
.a { top: 0 }
```

```css path=r/app/m.css
@import "clash";
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
