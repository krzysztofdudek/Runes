---
id: swift-import-attributes-and-access-edge
language: swift
category: import
expectation: edge
cites: "SE-0409; Attributes, testable; try 12 of the note"
---

## Rule

Attributes and an access level do not change what an import names.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
public struct Order {}
```

```swift path=Sources/App/A.swift
@preconcurrency internal import Core
```

```swift path=Sources/App/B.swift
@testable
internal import Core
```

## Expect

- Sources/App/A.swift:1 -> node:Core
- Sources/App/B.swift:2 -> node:Core
