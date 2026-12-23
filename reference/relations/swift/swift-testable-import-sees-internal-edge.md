---
id: swift-testable-import-sees-internal-edge
language: swift
category: import
expectation: edge
cites: "The Swift Programming Language, Attributes, testable; try 12 of the note"
---

## Rule

`@testable` shows what has no `public`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .testTarget(name: "CoreTests", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
struct Order {}
```

```swift path=Tests/CoreTests/Use.swift
@testable import Core
let o: Order? = nil
```

## Expect

- Tests/CoreTests/Use.swift:1 -> node:Core
- Tests/CoreTests/Use.swift:2 -> node:Core
