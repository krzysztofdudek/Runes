---
id: swift-associated-type-names-no-type-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Declarations, Protocol Associated Type Declaration; try 07 of the note"
---

## Rule

In a protocol an `associatedtype` hides a type of the module with the same name.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Item.swift
struct Item {}
```

```swift path=Sources/App/b/Store.swift
protocol Store { associatedtype Item; func get() -> Item }
```

## Expect

- silence
