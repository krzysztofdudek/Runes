---
id: swift-static-before-method-of-value-edge
language: swift
category: usage-site
expectation: edge
cites: "swift-nio, PipePair.ignoreSIGPIPE(socket:); try of 23 December with swiftc 6.4.4"
---

## Rule

Named on a type, a static member of a protocol comes before a method of a value the type itself has.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Pair.swift
protocol Kept {}
struct Pair: Kept {}
```

```swift path=Sources/App/b/Value.swift
extension Pair { func ignore() {} }
```

```swift path=Sources/App/c/Static.swift
extension Kept { static func ignore(_ handle: Int) {} }
```

```swift path=Sources/App/d/Use.swift
func f() { Pair.ignore(1) }
```

## Expect

- Sources/App/b/Value.swift:1 -> node:a
- Sources/App/c/Static.swift:1 -> node:a
- Sources/App/d/Use.swift:1 -> node:a
- Sources/App/d/Use.swift:1 -> node:c
