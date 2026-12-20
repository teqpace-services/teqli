# Teqli for Android

Play `.teq` designs in Jetpack Compose. Android 7 (API 24) or newer.

The engine is built from the repository (it needs Rust and the Android NDK):

```bash
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
scripts/build-android.sh
cd bindings/android && ./gradlew publishToMavenLocal
```

```kotlin
// settings: repositories { mavenLocal() }
dependencies { implementation("com.teqpace:teqli:0.0.1") }
```

```kotlin
val controller = rememberTeqliController()

TeqliView(
    asset = "button.teq.json", // in src/main/assets
    controller = controller,
    onEvent = { event -> println(event) }, // "nodeId:pressed"
)

controller.setInput("confirmed", true)
controller.play("intro") // a timeline
```

A design's [fields](../../spec/README.md#fields) are real `EditText`s, with their own keyboard, autofill and TalkBack:

```kotlin
controller.value("email")              // what was typed. An amount is plain digits: "25000"
controller.setValue("email", "ada@mail.com")
controller.values()                    // all of them, by node id
controller.check()                     // marks the wrong ones, goes to the first, returns whether all fit
controller.input("goal")               // an input's value now, also when the design changed it
```

What was typed is still there after the phone is turned, except in password fields. A design with something to drag lets the page
around it scroll from everywhere else. If you use `TeqliScene` yourself, call `release` once for every `press`; it draws fields as
text, and typing is up to you.

The view keeps the design's shape, sleeps when nothing moves, and follows the phone's dark colours and its
"remove animations" setting. `TeqliDocument(json)` plays a design you have as text; `TeqliScene` draws on any Android canvas.

Before Android 10, only the screen, overlay, darken and lighten blends are drawn; the others show plainly.

Tests need a phone or emulator: `./gradlew connectedAndroidTest`. Licence: MIT OR Apache-2.0.
