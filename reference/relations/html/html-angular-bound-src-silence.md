---
id: html-angular-bound-src-silence
language: html
category: dynamic
expectation: silence
cites: "Angular, Templates"
---

## Rule

`[src]` is another attribute than `src`, and `{{ }}` in `src` is filled in by Angular.

## Files

```html path=r/app/index.html
<img [src]="url"><img src="{{url}}">
```

## Expect

- silence
- r/app/index.html:1 answers absent unfollowed
