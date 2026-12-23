---
id: swift-package-of-the-repository-edge
language: swift
category: import
expectation: edge
cites: "PackageDescription, Package.Dependency"
---

## Rule

A module of another package of the repository is reached through `.package(path:)`.

## Files

```swift path=app/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "app", dependencies: [.package(path: "../kit")], targets: [.target(name: "App", dependencies: [.product(name: "Kit", package: "kit")])])
```

```swift path=kit/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "kit", products: [.library(name: "Kit", targets: ["Kit"])], targets: [.target(name: "Kit")])
```

```swift path=kit/Sources/Kit/Order.swift
public struct Order {}
```

```swift path=app/Sources/App/Use.swift
import Kit
func f(_ o: Order) {}
```

## Expect

- app/Sources/App/Use.swift:1 -> node:Kit
- app/Sources/App/Use.swift:2 -> node:Kit
