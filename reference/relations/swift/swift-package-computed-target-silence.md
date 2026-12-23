---
id: swift-package-computed-target-silence
language: swift
category: dynamic
expectation: silence
cites: "swift-nio i swift-collections, Package.swift"
---

## Rule

A target whose path the manifest computes is there, but nobody can say where, so an import of it is not followed.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let prefix = "Core"
let package = Package(name: "p", targets: [.target(name: "CoreKit", path: "\(prefix)/Sources"), .target(name: "App", dependencies: ["CoreKit"])])
```

```swift path=Core/Sources/Order.swift
public struct Order {}
```

```swift path=Sources/App/Use.swift
import CoreKit
```

## Expect

- silence
- Sources/App/Use.swift:1 answers absent unfollowed
