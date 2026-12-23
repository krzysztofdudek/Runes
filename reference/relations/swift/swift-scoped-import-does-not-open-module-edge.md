---
id: swift-scoped-import-does-not-open-module-edge
language: swift
category: trap
expectation: edge
cites: "The Swift Programming Language, Declarations, Import Declaration; try 56 of the note"
---

## Rule

An import of one name does not let in the rest of the module.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/a/Order.swift
public struct Order {}
```

```swift path=Sources/Core/b/URL.swift
public struct URL {}
```

```swift path=Sources/App/Use.swift
import Foundation
import struct Core.Order
let o: Order? = nil
let u: URL? = nil
```

## Expect

- Sources/App/Use.swift:2 -> node:a
- Sources/App/Use.swift:3 -> node:a
- Sources/App/Use.swift:4 answers absent outside
