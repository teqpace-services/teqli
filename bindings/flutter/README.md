# teqli

Play `.teq` designs in Flutter. A `.teq` file comes from the [Teqli editor](https://teqli.teqpace.com/editor/):
shapes, text, images and animations that also react, using physics and a personality.

```dart
import 'package:teqli/teqli.dart';

final controller = TeqliController();

TeqliView.asset(
  'assets/button.teq.json',
  controller: controller,
  inputs: const {'confirmed': false},
  onEvent: (event) => print(event), // "nodeId:pressed"
);

controller.setInput('confirmed', true);
controller.play('intro'); // a timeline
```

Add the file under `assets:` in your `pubspec.yaml`. The view keeps the design's shape, sleeps when nothing
moves and follows the phone's reduce-motion setting.

**Platforms:** Android (arm64, armv7, x86_64) for now. iOS is planned.
