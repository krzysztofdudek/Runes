---
id: swift-package-inside-package-edge
language: swift
category: import
expectation: edge
cites: "PackageBuilder.swift"
---

## Rule

A target excludes a folder with a package of its own, and the names of that folder stay out.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App", path: "Code", exclude: ["Tools"])])
```

```swift path=Code/a/Order.swift
struct Order {}
```

```swift path=Code/b/Use.swift
let o: Order? = nil
```

```swift path=Code/Tools/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "tools", targets: [.target(name: "Tool")])
```

```swift path=Code/Tools/Sources/Tool/Order.swift
struct Order {}
```

## Expect

- Code/b/Use.swift:1 -> node:a
