---
id: css-url-custom-property-used-elsewhere-silence
language: css
category: trap
expectation: silence
cites: "CSS Variables 2 §2.1"
---

## Rule

The sheet that uses the property may stand in another folder.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
:root { --i: url(../img/a.png) }
```

```css path=r/other/n.css
.a { background: var(--i) }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
