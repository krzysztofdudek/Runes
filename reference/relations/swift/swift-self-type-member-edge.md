---
id: swift-self-type-member-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Expressions, Self; CodexBar, 585 uses"
---

## Rule

`Self` stands for the type around, so what follows it is read as a member of that type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Box.swift
struct Box {
  func f() { _ = Self.empty }
  func g() -> Self.Row { Self.Row() }
}
```

```swift path=Sources/App/b/BoxMore.swift
extension Box {
  struct Row {}
  static let empty = 0
}
```

## Expect

- Sources/App/a/Box.swift:2 -> node:b
- Sources/App/a/Box.swift:3 -> node:b
- Sources/App/b/BoxMore.swift:1 -> node:a
