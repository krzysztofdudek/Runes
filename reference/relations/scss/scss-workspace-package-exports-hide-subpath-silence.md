---
id: scss-workspace-package-exports-hide-subpath-silence
language: scss
category: trap
expectation: silence
cites: "trial W 28"
---

## Rule

With exports, a path they do not list is not followed.

## Files

```scss path=app/m.scss
@use "@x/base/colors";
```

```json path=package.json
{"workspaces":["packages/*"]}
```

```json path=packages/base/package.json
{"name":"@x/base","exports":{".":{"sass":"./i.scss"}}}
```

```scss path=packages/base/i.scss
```

```scss path=packages/base/_colors.scss
```

## Expect

- app/m.scss:1 answers absent unfollowed
- silence
