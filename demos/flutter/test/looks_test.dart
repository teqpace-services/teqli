// Every way to fill, outline, shade and dress words: spec/samples/looks.teq.json, looked at in a few places.
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:teqli/teqli.dart';

void main() {
  testWidgets('every look is drawn', (tester) async {
    await tester.binding.setSurfaceSize(const Size(640, 450));
    final scene = Teqli.instance.load(File('../../spec/samples/looks.teq.json').readAsStringSync()), key = GlobalKey();
    await tester.pumpWidget(MaterialApp(home: Center(child: RepaintBoundary(key: key, child: SizedBox(width: 640, height: 450, child: TeqliView(scene: scene))))));
    // The fonts inside a design take a moment to be read.
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 400)));
    await tester.pump(const Duration(milliseconds: 16));
    await tester.runAsync(() async {
      final image = await (key.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage(pixelRatio: 2);
      final shots = Platform.environment['SHOTS'];
      if (shots != null) File('$shots/looks-flutter.png').writeAsBytesSync((await image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      final p = (await image.toByteData())!;
      void near(int x, int y, List<int> want, String what) {
        final i = (y * 2 * image.width + x * 2) * 4, got = [for (var k = 0; k < 3; k++) p.getUint8(i + k)];
        expect([for (var k = 0; k < 3; k++) (got[k] - want[k]).abs() < 12], everyElement(isTrue), reason: '$what: $got, not $want');
      }

      const orange = [255, 138, 101], dark = [35, 23, 51], white = [255, 255, 255];
      near(24, 24, white, 'a round corner');
      near(117, 23, orange, 'a sharp corner');
      near(385, 55, dark, 'an outline inside');
      near(376, 55, white, 'nothing outside it');
      near(505, 55, dark, 'an outline outside');
      near(515, 55, orange, 'nothing inside it');
      near(380, 155, [255, 213, 79], 'a second outline');
      near(143, 265, [60, 36, 57], 'a shadow inside');
      near(190, 265, orange, 'none in the middle');
      near(385, 265, [123, 63, 196], 'a shadow made bigger');
    });
    scene.dispose();
  }, skip: Platform.environment['TEQLI_LIB'] == null);
}
