---
id: swift-damaged-file-declaration-unknown-silence
language: swift
category: trap
expectation: silence
cites: "the rule of Runes (kotlin-unrecoverable-decl-fails-closed)"
---

## Rule

Part of a file that could not be read may declare the name, so it is not taken from elsewhere.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Broken.swift
struct Host { let = ; struct Order {} ; func f(_ o: Order) {} }
```

## Expect

- silence
