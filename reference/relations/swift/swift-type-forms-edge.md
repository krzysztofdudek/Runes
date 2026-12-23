---
id: swift-type-forms-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Types"
---

## Rule

A type named inside an array, a dictionary, an optional, `any`, `some`, a function type, a tuple, a metatype or `throws(…)` is a use of it.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Kinds.swift
struct Item: Hashable {}
protocol Shape {}
struct Failure: Error {}
```

```swift path=Sources/App/b/Use.swift
struct Use {
  let list: [Item]
  let map: [Item: Int]
  let maybe: Item?
  let boxed: any Shape
  let call: (Item) -> Void
  let pair: (Item, Int)
  let meta: Item.Type
  func f(_ s: some Shape) {}
  func g() throws(Failure) {}
}
```

## Expect

- Sources/App/b/Use.swift:2 -> node:a
- Sources/App/b/Use.swift:3 -> node:a
- Sources/App/b/Use.swift:4 -> node:a
- Sources/App/b/Use.swift:5 -> node:a
- Sources/App/b/Use.swift:6 -> node:a
- Sources/App/b/Use.swift:7 -> node:a
- Sources/App/b/Use.swift:8 -> node:a
- Sources/App/b/Use.swift:9 -> node:a
- Sources/App/b/Use.swift:10 -> node:a
