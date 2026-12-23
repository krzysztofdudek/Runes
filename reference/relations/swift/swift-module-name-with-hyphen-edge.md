---
id: swift-module-name-with-hyphen-edge
language: swift
category: import
expectation: edge
cites: "try 40 of the note"
---

## Rule

The target `App-Core` is imported as `App_Core`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App-Core", path: "Sources/App_Core"), .target(name: "App", dependencies: ["App-Core"])])
```

```swift path=Sources/App_Core/Order.swift
public struct Order {}
```

```swift path=Sources/App/Use.swift
import App_Core
let o: Order? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:App_Core
- Sources/App/Use.swift:2 -> node:App_Core
