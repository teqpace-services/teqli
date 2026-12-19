# Android, with Jetpack Compose

`com.teqpace:teqli` plays `.teq` files in a Compose app, with the same engine as the web. Android 7 or newer. It isn't on
Maven Central yet, so for now it's built from the repository. That needs Rust and the Android NDK.

```bash
git clone https://github.com/teqpace-services/teqli
cd teqli
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
scripts/build-android.sh
cd bindings/android && ./gradlew publishToMavenLocal
```

```kotlin
// settings.gradle.kts: repositories { mavenLocal() }
dependencies { implementation("com.teqpace:teqli:0.0.1") }
```

Put the design in `src/main/assets`.

```kotlin
val controller = rememberTeqliController()

TeqliView(
    asset = "button.teq.json",
    controller = controller,
    onEvent = { event -> println(event) }, // "button:pressed"
)

controller.setInput("confirmed", true)
controller.play("intro") // a timeline
```

The view keeps the design's shape, sleeps when nothing moves, and follows the phone's dark colours and its
"remove animations" setting.

## Good to know

- `TeqliDocument(json)` plays a design you have as text. `TeqliScene` draws on any Android canvas, without Compose.
- Before Android 10, only the screen, overlay, darken and lighten blends are drawn. The others show plainly.
- For a small movement you don't need the player: **Export → Code for developers** gives plain Compose code.
