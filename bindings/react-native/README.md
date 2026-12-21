# @teqpace/teqli-react-native

Plays [Teqli](https://teqli.teqpace.com) designs in React Native. An **early preview**.

```sh
npm install @teqpace/teqli-react-native react-native-webview
```

```jsx
import { TeqliView } from "@teqpace/teqli-react-native";
import design from "./button.teq.json";

<TeqliView
  document={design}
  style={{ width: "100%", aspectRatio: 4 / 3 }}
  inputs={{ confirmed: true }}
  onEvent={({ node, event }) => console.log(node, event)}
/>
```

A `ref` gives `setInput(id, value)`, `play(timeline)` and `stop(timeline)`. `theme="dark"` picks the dark colours; without it
the design follows the phone.

Fields in a design are real inputs. These answer with a promise, since the design runs in a WebView:

```js
await ref.current.value("email");   // what was typed. An amount is plain digits: "25000"
await ref.current.setValue("email", "ada@mail.com");
await ref.current.values();         // all of them, by node id
await ref.current.check();          // marks the wrong ones, goes to the first, says whether all fit
await ref.current.input("goal");    // an input's value now, also when the design changed it
```

A field's `changed` and `done` events carry its `value`. For a password too: don't log those.

On Android, a list around a design with something to drag doesn't scroll from inside the design.

A design whose style turns on **buzzes** buzzes on Android when the app asks for `android.permission.VIBRATE` in its manifest.
iPhones stay still here: React Native has only a long buzz for them. **Small sounds** play on both.

It runs the web player in a WebView, so it looks the same as on the web and needs no native build of its own. Each view is a
WebView: fine for a hero, a button or a mascot, heavy for a long list of them. For native drawing use the Compose, SwiftUI or
Flutter player.

The page it shows is made by `node scripts/build-react-native.mjs`, after `scripts/build-web.sh`. License: MIT or Apache 2.0.
