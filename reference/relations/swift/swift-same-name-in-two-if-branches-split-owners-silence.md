---
id: swift-same-name-in-two-if-branches-split-owners-silence
language: swift
category: trap
expectation: silence
cites: "try 46 of the note"
---

## Rule

Two files of two owners declare one name under opposite conditions, and Runes decides neither condition.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/linux/Lock.swift
#if os(Linux)
struct Lock {}
#endif
```

```swift path=Sources/App/apple/LockApple.swift
#if !os(Linux)
struct Lock {}
#endif
```

```swift path=Sources/App/c/Use.swift
let l = Lock()
```

## Expect

- silence
- Sources/App/c/Use.swift:1 answers ambiguous Sources/App/apple/LockApple.swift, Sources/App/linux/Lock.swift
