---
id: html-django-relative-extends-silence
language: html
category: import
expectation: silence
cites: "Django, the template language, extends"
---

## Rule

A relative name in a tag of another tool is not followed either.

## Files

```html path=t/dir1/a.html
{% extends "../b/base.html" %}
```

```html path=t/b/base.html
<p>x</p>
```

## Expect

- silence
- t/dir1/a.html:1 answers absent unfollowed
