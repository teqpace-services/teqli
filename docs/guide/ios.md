# iPhone and Mac, with SwiftUI

The `Teqli` Swift package plays `.teq` files in SwiftUI, UIKit and AppKit. iOS 15, macOS 13 or newer. Its engine is built
from the repository, which needs Rust and Xcode.

```bash
git clone https://github.com/teqpace-services/teqli
cd teqli
rustup target add aarch64-apple-ios aarch64-apple-ios-sim aarch64-apple-darwin x86_64-apple-darwin
scripts/build-swift.sh
```

In Xcode, add `bindings/swift` as a local package, and `button.teq.json` to your app target.

```swift
import SwiftUI
import Teqli

struct Design: View {
    @StateObject private var teqli = TeqliController()
    var body: some View {
        TeqliView("button.teq", controller: teqli) { event in print(event) } // "button:pressed"
            .aspectRatio(400 / 300, contentMode: .fit)
        Button("Confirm") { teqli.setInput("confirmed", true) }
    }
}
```

`teqli.play("intro")` plays a timeline. The view sleeps when nothing moves, and follows the system's dark colours and
reduced motion.

## Good to know

- Without SwiftUI, use `TeqliCanvas` and give it a `TeqliScene(json:)`.
- The simulator build is for Macs with Apple silicon.
- For a small movement you don't need the player: **Export → Code for developers** gives plain SwiftUI code.
