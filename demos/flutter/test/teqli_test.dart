// Run with: TEQLI_LIB=../../target/release/libteqli.dylib flutter test
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:teqli/teqli.dart';
import 'package:teqli_demo/main.dart';

void main() {
  final hasLib = Platform.environment['TEQLI_LIB'] != null;

  test('the core runs through dart:ffi', () {
    final scene = Teqli.instance.load(File('assets/shy-delete.teq.json').readAsStringSync());
    final b = scene.nodeIndex('n_delete');
    expect(b, 1);
    final home = scene.node(b);
    expect(scene.pointerDown(home.x, home.y), isEmpty, reason: 'not confirmed yet');
    scene.setPointer(home.x, home.y);
    for (var i = 0; i < 60; i++) {
      scene.step(1 / 60);
    }
    final dodged = scene.node(b);
    expect((Offset(dodged.x, dodged.y) - Offset(home.x, home.y)).distance, greaterThan(60));

    expect(scene.setInput('confirmed', true), isTrue);
    for (var i = 0; i < 180; i++) {
      scene.step(1 / 60);
    }
    final back = scene.node(b);
    expect(scene.state(b), 'ready');
    expect(scene.pointerDown(back.x, back.y), ['n_delete:delete']);
    expect(scene.personality(b).shyness, closeTo(0.9, 1e-6));
    expect(() => Teqli.instance.load('{"format":"png"}'), throwsFormatException);
    scene.dispose();
  }, skip: hasLib ? false : 'set TEQLI_LIB to the host build of libteqli');

  test('a file saved by the editor plays', () {
    final scene = Teqli.instance.load(File('assets/button-and-mascot.teq.json').readAsStringSync());
    int named(String name) => scene.nodes.indexWhere((n) => n['name'] == name);
    final button = named('Rectangle 1'), body = named('Ellipse 1');
    final home = scene.node(body);
    for (var i = 0; i < 60; i++) {
      scene.setPointer(700.0 + i, home.y);
      scene.step(1 / 60);
    }
    expect(scene.node(body).x, greaterThan(home.x + 15));
    expect(scene.node(named('Left pupil')).x, greaterThan(scene.node(named('Left eye')).x + 2));
    final b = scene.node(button);
    expect(scene.pointerDown(b.x, b.y), [endsWith(':pressed')]);
    scene.dispose();
  }, skip: hasLib ? false : 'set TEQLI_LIB to the host build of libteqli');

  // Set TEQLI_SHOTS to a folder to keep the pictures, and TEQLI_FILE to add a design to draw.
  testWidgets('every example draws something', (tester) async {
    final env = Platform.environment, shots = env['TEQLI_SHOTS'];
    final files = [
      ...Directory('../../examples').listSync().map((f) => f.path).where((p) => p.endsWith('.teq.json')),
      ?env['TEQLI_FILE'],
    ]..sort();
    expect(files.length, greaterThanOrEqualTo(10));
    for (final path in files) {
      final scene = Teqli.instance.load(File(path).readAsStringSync());
      final size = Size((scene.board['width'] as num).toDouble(), (scene.board['height'] as num).toDouble());
      scene.setInput('show', true);
      for (final t in ['burst', 'on']) {
        scene.play(t);
      }
      scene.step(0.25);
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      final key = GlobalKey();
      await tester.pumpWidget(
        MaterialApp(home: Center(child: RepaintBoundary(key: key, child: TeqliView(scene: scene, key: ValueKey(path))))),
      );
      // Pictures inside a design take a moment to be read.
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 150)));
      await tester.pump(const Duration(milliseconds: 16));
      await tester.runAsync(() async {
        final image = await (key.currentContext!.findRenderObject()! as RenderRepaintBoundary).toImage();
        final pixels = (await image.toByteData())!.buffer.asUint32List();
        expect(pixels.toSet().length, greaterThan(8), reason: '$path looks empty');
        if (shots != null) {
          final png = await image.toByteData(format: ui.ImageByteFormat.png);
          File('$shots/${path.split('/').last}.png').writeAsBytesSync(png!.buffer.asUint8List());
        }
      });
      expect(tester.takeException(), isNull, reason: path);
      await tester.pumpWidget(const SizedBox());
      scene.dispose();
    }
    tester.view.reset();
  }, skip: !hasLib);

  testWidgets('the demos build and run', (tester) async {
    await tester.pumpWidget(const TeqliDemoApp());
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump(const Duration(milliseconds: 100));
    for (var i = 0; i < 10 && find.byType(TeqliView).evaluate().isEmpty; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.byType(TeqliView), findsOneWidget);
    await tester.tap(find.text('Examples'));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.text('Shy Delete'));
    for (var i = 0; i < 20 && find.byType(TextField).evaluate().isEmpty; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    await tester.enterText(find.byType(TextField), 'DELETE');
    await tester.pump(const Duration(seconds: 2));
    expect(tester.takeException(), isNull);
  }, skip: !hasLib);
}
