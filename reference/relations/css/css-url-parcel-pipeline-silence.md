---
id: css-url-parcel-pipeline-silence
language: css
category: dynamic
expectation: silence
cites: "Parcel documentation"
---

## Rule

A scheme before a relative path is a pipeline of Parcel.

## Files

```asset path=r/img/a.png
x
```

```css path=r/app/m.css
.a { background: url("data-url:../img/a.png") }
```

## Expect

silence
r/app/m.css:1 answers absent unfollowed
