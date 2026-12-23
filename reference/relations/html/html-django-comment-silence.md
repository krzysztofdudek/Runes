---
id: html-django-comment-silence
language: html
category: trap
expectation: silence
cites: "Django, the template language, comment"
---

## Rule

A tag inside a comment of the template tool gives no edge.

## Files

```html path=t/a.html
{# {% include "b/x.html" %} #}
{% comment %}{% include "b/x.html" %}{% endcomment %}
```

```html path=t/b/x.html
<p>x</p>
```

## Expect

- silence
