---
id: swift-import-own-module-edge
language: swift
category: import
expectation: edge
cites: "The Swift Programming Language, Declarations, Import Declaration"
---

## Rule

An import of a module of the repository leads to it, and a name it declares to its file.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
public struct Order { public init() {} }
```

```swift path=Sources/App/Use.swift
import Core
let o = Order()
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Core
