---
id: html-speculation-rules-silence
language: html
category: usage-site
expectation: silence
cites: "HTML 7.6.1"
---

## Rule

A speculation rule is a navigation to come, like a link.

## Files

```html path=r/app/index.html
<script type="speculationrules">{"prefetch":[{"urls":["../b/p.html"]}]}</script>
```

```html path=r/b/p.html
<p></p>
```

## Expect

- silence
