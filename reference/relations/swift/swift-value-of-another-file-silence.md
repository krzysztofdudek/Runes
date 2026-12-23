---
id: swift-value-of-another-file-silence
language: swift
category: trap
expectation: silence
cites: "The Swift Programming Language, Declarations, Top-Level Code"
---

## Rule

A value of another file of the module gives no edge, and the answer says that the use is not followed.

## Files

```swift path=Package.swift
// swift-tools-version:5.10
import PackageDescription
let package = Package(name: "p", targets: [.target(name: "App")])
```

```swift path=Sources/App/a/Limits.swift
let MAX_SIZE = 4096
```

```swift path=Sources/App/b/Use.swift
let size = UInt32(MAX_SIZE)
```

## Expect

- silence
- Sources/App/b/Use.swift:1 answers absent outside
- Sources/App/b/Use.swift:1 answers absent unfollowed
