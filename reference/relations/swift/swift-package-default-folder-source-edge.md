---
id: swift-package-default-folder-source-edge
language: swift
category: import
expectation: edge
cites: "PackageBuilder.swift, predefined source directories"
---

## Rule

`Source` stands in for `Sources`.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "Core"), .target(name: "App", dependencies: ["Core"])])
```

```swift path=Source/Core/Order.swift
public struct Order {}
```

```swift path=Source/App/Use.swift
import Core
func f(_ o: Order) {}
```

## Expect

- Source/App/Use.swift:1 -> node:Core
- Source/App/Use.swift:2 -> node:Core
