---
id: swift-package-only-target-takes-folder-edge
language: swift
category: import
expectation: edge
cites: "PackageBuilder.swift, findPath; try 42 of the note"
---

## Rule

The only target of its kind may take the whole default folder.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Solo")])
```

```swift path=Sources/a/Order.swift
struct Order {}
```

```swift path=Sources/b/Use.swift
let o: Order? = nil
```

## Expect

- Sources/b/Use.swift:1 -> node:a
