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

A design's fields are real `TextField`s, with their own keyboard, autofill and screen reader support:

```dart
controller.value('email'); // what was typed. An amount is plain digits: '25000'
controller.setValue('email', 'ada@mail.com');
controller.values; // all of them, by node id
controller.check(); // marks the wrong ones, goes to the first, returns whether all fit
controller.input('goal'); // an input's value now, also when the design changed it
```

A date field opens a calendar in a `MaterialApp`, and is typed as `2026-12-31` elsewhere. If you use `TeqliScene` without a view,
call `pointerUp` once for every `pointerDown`.

**Platforms:** Android (arm64, armv7, x86_64) for now. iOS is planned.
