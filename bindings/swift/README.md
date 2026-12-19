# Teqli for Swift

Play `.teq` designs on iPhone, iPad and Mac, in SwiftUI, UIKit or AppKit. iOS 15 and macOS 13 or newer.

The engine is built from the repository (it needs Rust and Xcode):

```bash
rustup target add aarch64-apple-ios aarch64-apple-ios-sim aarch64-apple-darwin x86_64-apple-darwin
scripts/build-swift.sh
```

Then add `bindings/swift` to your app as a local package, and the design to your app target.

```swift
import SwiftUI
import Teqli

struct Design: View {
    @StateObject private var teqli = TeqliController()
    var body: some View {
        TeqliView("button.teq", controller: teqli) { event in print(event) } // button.teq.json; "nodeId:pressed"
            .aspectRatio(400 / 300, contentMode: .fit)
        Button("Confirm") { teqli.setInput("confirmed", true) }
    }
}
```

`teqli.play("intro")` plays a timeline. The view sleeps when nothing moves, and follows the system's dark colours and
reduced motion. Without SwiftUI, use `TeqliCanvas` and give it a `TeqliScene(json:)`.

Tests: `swift test`. The simulator build is for Macs with Apple silicon. Licence: MIT OR Apache-2.0.
