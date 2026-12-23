---
id: scss-rails-load-path-edge
language: scss
category: import
expectation: edge
cites: "Rails asset pipeline"
---

## Rule

Rails gives app/assets/stylesheets to Sass.

## Files

```asset path=Gemfile
gem "rails"
```

```scss path=app/assets/stylesheets/pages/m.scss
@use "base/x";
```

```scss path=app/assets/stylesheets/base/_x.scss
```

## Expect

- app/assets/stylesheets/pages/m.scss:1 -> node:base
