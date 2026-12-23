---
id: swift-comment-string-regex-names-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, LexicalStructure"
---

## Rule

A name in a comment, a string, a regular expression or the label of an argument is no use of a type.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Order.swift
struct Order {}
```

```swift path=Sources/App/b/Use.swift
// Order()
/* Order /* Order */ */
let s = "Order() \\(Order)"
let r = #"\(Order)"#
let x = #/Order/#
func f(Order: Int) {}
func g() { f(Order: 1) }
```

## Expect

- silence
