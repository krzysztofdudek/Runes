---
id: swift-no-target-import-and-name-edge
language: swift
category: import
expectation: edge
cites: "the note, 5.2"
---

## Rule

A file only Xcode puts in a module: its import is followed, and so is a name no other such file declares.

## Files

```swift path=kit/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "kit", products: [.library(name: "Kit", targets: ["Kit"])], targets: [.target(name: "Kit")])
```

```swift path=kit/Sources/Kit/Order.swift
public struct Order {}
```

```swift path=App/a/Screen.swift
import Kit
func f(_ o: Order) {}
```

## Expect

- App/a/Screen.swift:1 -> node:Kit
- App/a/Screen.swift:2 -> node:Kit
