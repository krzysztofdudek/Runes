---
id: swift-no-target-own-name-silence
language: swift
category: trap
expectation: silence
cites: "the note, 5.2"
---

## Rule

Two files of no target may be one module or two, so a name another one declares is not followed.

## Files

```swift path=kit/Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "kit", products: [.library(name: "Kit", targets: ["Kit"])], targets: [.target(name: "Kit")])
```

```swift path=kit/Sources/Kit/Order.swift
public struct Order {}
```

```swift path=App/a/Order.swift
struct Order {}
```

```swift path=App/b/Screen.swift
import Kit
let o: Order? = nil
```

## Expect

- App/b/Screen.swift:1 -> node:Kit
- App/b/Screen.swift:2 answers absent unfollowed
