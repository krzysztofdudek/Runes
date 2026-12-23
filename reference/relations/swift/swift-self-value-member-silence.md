---
id: swift-self-value-member-silence
language: swift
category: dynamic
expectation: silence
cites: "The Swift Programming Language, Expressions, Self; the lead, 22.12.2026"
---

## Rule

A member through `self` is as silent as the same member written alone.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Box.swift
struct Box {
  func f() -> Int { self.count }
  func g() -> Int { count }
}
```

```swift path=Sources/App/b/BoxMore.swift
extension Box { var count: Int { 1 } }
```

## Expect

- Sources/App/b/BoxMore.swift:1 -> node:a
