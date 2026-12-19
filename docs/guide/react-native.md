# React Native

`@teqpace/teqli-react-native` plays `.teq` files with the web player, inside a WebView. It isn't on npm yet, so for now it's
packed from the repository:

```bash
git clone https://github.com/teqpace-services/teqli
cd teqli && scripts/build-web.sh && cd bindings/react-native && npm pack
```

In your app:

```bash
npm install ../teqli/bindings/react-native/teqpace-teqli-react-native-0.0.1.tgz react-native-webview
```

```jsx
import { useRef } from "react";
import { TeqliView } from "@teqpace/teqli-react-native";
import design from "./button.teq.json";

const teqli = useRef(null);

<TeqliView
  ref={teqli}
  document={design}
  style={{ width: "100%", aspectRatio: 4 / 3 }}
  inputs={{ confirmed: false }}
  onEvent={({ node, event }) => console.log(node, event)}
/>

teqli.current.setInput("confirmed", true);
teqli.current.play("intro"); // a timeline
```

It looks the same as on the web and needs no native build of its own. Each view is a WebView, so it suits a button, a hero or
a mascot, and is heavy in a long list.
