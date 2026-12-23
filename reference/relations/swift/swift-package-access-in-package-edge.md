---
id: swift-package-access-in-package-edge
language: swift
category: import
expectation: edge
cites: "SE-0386"
---

## Rule

`package` is seen in the whole package.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Sources/Core/Order.swift
package struct Order {}
```

```swift path=Sources/App/Use.swift
import Core
let o: Order? = nil
```

## Expect

- Sources/App/Use.swift:1 -> node:Core
- Sources/App/Use.swift:2 -> node:Core
