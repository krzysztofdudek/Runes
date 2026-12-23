---
id: swift-typealias-edge
language: swift
category: usage-site
expectation: edge
cites: "The Swift Programming Language, Declarations, Type Alias Declaration; try 19 of the note"
---

## Rule

A use of an alias leads to the file of the alias, the alias to the file of its type, and a member behind it to the type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order { struct Line {} }
```

```swift path=Sources/App/b/Ticket.swift
typealias Ticket = Order
```

```swift path=Sources/App/c/Use.swift
let l: Ticket.Line? = nil
```

## Expect

- Sources/App/b/Ticket.swift:1 -> node:a
- Sources/App/c/Use.swift:1 -> node:b
- Sources/App/c/Use.swift:1 -> node:a
