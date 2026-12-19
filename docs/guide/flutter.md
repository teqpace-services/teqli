# Teqli in Flutter

The `teqli` package plays `.teq` files in a Flutter app with the same engine as the web. It isn't on pub.dev yet, so for now
it's used from the repository:

```bash
git clone https://github.com/teqpace-services/teqli
cd teqli && scripts/build-flutter.sh
```

```yaml
dependencies:
  teqli:
    path: ../teqli/bindings/flutter

flutter:
  assets:
    - assets/button.teq.json
```

```dart
import 'package:teqli/teqli.dart';

final controller = TeqliController();

TeqliView.asset(
  'assets/button.teq.json',
  controller: controller,
  inputs: const {'confirmed': false},
  onEvent: (event) => print(event), // "button:pressed"
);

controller.setInput('confirmed', true);
controller.play('intro'); // a timeline
```

The view keeps the design's shape, sleeps when nothing moves and follows the phone's reduced-motion setting.

It runs on Android (arm64, armv7 and x86_64). iOS is planned.
