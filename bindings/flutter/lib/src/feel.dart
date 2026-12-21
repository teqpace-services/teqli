// Buzzes and small sounds, for designs that turn them on. MIT OR Apache-2.0.
import 'package:flutter/services.dart';

/// The events the core sends for a buzz and a sound. What follows the colon is the kind:
/// tap, tick, done, oops or firm.
const feelBuzz = 'teqli-buzz';
const feelSound = 'teqli-sound';

/// The phone's own taps. Flutter has no small sounds of its own beyond the system click, so every sound is that click.
void feel(String what, String kind) {
  if (what == feelBuzz) {
    switch (kind) {
      case 'tick':
        HapticFeedback.selectionClick();
      case 'done':
        HapticFeedback.mediumImpact();
      case 'oops' || 'firm':
        HapticFeedback.heavyImpact();
      default:
        HapticFeedback.lightImpact();
    }
  } else if (what == feelSound) {
    SystemSound.play(SystemSoundType.click);
  }
}
