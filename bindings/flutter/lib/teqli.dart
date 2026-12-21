/// Play `.teq` designs in Flutter.
///
/// ```dart
/// TeqliView.asset('assets/button.teq.json', onEvent: (e) => print(e))
/// ```
library;

export 'src/core.dart' show Teqli, TeqliScene, TeqliNode, Personality;
export 'src/feel.dart' show feel, feelBuzz, feelSound;
export 'src/paint.dart' show paintTeq, hexColor;
export 'src/view.dart' show TeqliView, TeqliController, TeqliStats, TeqliPaint;
