---
id: swift-reexported-module-edge
language: swift
category: import
expectation: edge
cites: "UnderscoredAttributes.md; try 08 of the note"
---

## Rule

`@_exported import` in one file holds in the whole module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
public struct Order { public init() {} }
```

```swift path=Sources/App/a/Exports.swift
@_exported import Core
```

```swift path=Sources/App/b/Use.swift
let o = Order()
```

## Expect

- Sources/App/a/Exports.swift:1 -> node:Core
- Sources/App/b/Use.swift:1 -> node:Core
