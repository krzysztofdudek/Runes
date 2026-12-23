// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "Till",
    products: [.library(name: "Till", targets: ["Till"])],
    dependencies: [
        .package(name: "Shelf", path: "../Shelf"),
        .package(name: "Teapot", path: "../Teapot"),
        .package(name: "Kettle", path: "../Kettle"),
    ],
    targets: [
        .target(
            name: "Till",
            dependencies: [
                .product(name: "Shelf", package: "Shelf"),
                .product(name: "Teapot", package: "Teapot"),
            ],
            swiftSettings: [.defaultIsolation(MainActor.self)]
        ),
        .testTarget(
            name: "TillTests",
            dependencies: ["Till", .product(name: "Kettle", package: "Kettle")],
            swiftSettings: [.swiftLanguageMode(.v6)]
        )
    ]
)
