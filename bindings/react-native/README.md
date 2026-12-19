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

It runs the web player in a WebView, so it looks the same as on the web and needs no native build of its own. Each view is a
WebView: fine for a hero, a button or a mascot, heavy for a long list of them. For native drawing use the Compose, SwiftUI or
Flutter player.

The page it shows is made by `node scripts/build-react-native.mjs`, after `scripts/build-web.sh`. License: MIT or Apache 2.0.
