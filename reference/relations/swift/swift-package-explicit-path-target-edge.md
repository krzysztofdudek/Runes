---
id: swift-package-explicit-path-target-edge
language: swift
category: import
expectation: edge
cites: "PackageBuilder.swift, findPath; try 40 of the note"
---

## Rule

A target with `path:` takes the folder it names.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core", path: "Code/Kernel"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Code/Kernel/Order.swift
public struct Order {}
```

```swift path=Sources/App/Use.swift
import Core
let o: Order? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:Kernel
- Sources/App/Use.swift:2 -> node:Kernel
