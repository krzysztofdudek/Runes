---
id: scss-tilde-slash-alias-silence
language: scss
category: trap
expectation: silence
cites: "Mastodon"
---

## Rule

~/ is no package: without an alias that reads it, nothing says where it leads.

## Files

```scss path=app/m.scss
@use "~/styles/x";
```

```scss path=src/styles/x.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
