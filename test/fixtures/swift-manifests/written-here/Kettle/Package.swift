// swift-tools-version: 6.2
import PackageDescription

// Boils water. Knows no other package of the shop.
let package = Package(
    name: "Kettle",
    platforms: [.macOS(.v15), .iOS(.v18)],
    products: [.library(name: "Kettle", targets: ["Kettle"])],
    dependencies: [.package(url: "https://example.com/thermometer.git", from: "3.1.0")],
    targets: [
        .target(name: "Kettle", dependencies: ["Thermometer"], swiftSettings: [.swiftLanguageMode(.v6)]),
        .testTarget(name: "KettleTests", dependencies: ["Kettle"]),
    ]
)
