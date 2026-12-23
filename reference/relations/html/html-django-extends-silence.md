---
id: html-django-extends-silence
language: html
category: import
expectation: silence
cites: "Django, the template language, extends"
---

## Rule

A tag of another tool that pulls in a file is not followed: the name counts from folders the settings give.

## Files

```html path=app/templates/app/a.html
{% extends "base.html" %}
```

```html path=templates/base.html
<p>x</p>
```

## Expect

- silence
- app/templates/app/a.html:1 answers absent unfollowed
