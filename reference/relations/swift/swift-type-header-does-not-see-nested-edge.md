---
id: swift-type-header-does-not-see-nested-edge
language: swift
category: trap
expectation: edge
cites: "try 48 of the note"
---

## Rule

The list after the colon does not see the members of its own type, so the type nested there does not hide the one of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kind.swift
protocol Kind {}
```

```swift path=Sources/App/b/Head.swift
struct Head: Kind {
  struct Kind {}
}
```

## Expect

- Sources/App/b/Head.swift:1 -> node:a
