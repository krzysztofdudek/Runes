---
id: swift-import-single-declaration-edge
language: swift
category: import
expectation: edge
cites: "The Swift Programming Language, Declarations, Import Declaration; try 11 of the note"
---

## Rule

`import struct M.T` leads to the file of the declaration.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/a/Order.swift
public struct Order {}
```

```swift path=Sources/Core/b/Bill.swift
public struct Bill {}
```

```swift path=Sources/App/Use.swift
import struct Core.Order
```

## Expect

- Sources/App/Use.swift:1 -> node:a
