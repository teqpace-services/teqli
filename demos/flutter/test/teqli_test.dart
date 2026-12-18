// Run with: TEQLI_LIB=../../target/release/libteqli.dylib flutter test
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:teqli_demo/main.dart';
import 'package:teqli_demo/teqli.dart';
import 'package:teqli_demo/teqli_view.dart';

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

  testWidgets('the demos build and run', (tester) async {
    await tester.pumpWidget(const TeqliDemoApp());
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 200)));
    await tester.pump(const Duration(milliseconds: 100));
    for (var i = 0; i < 10 && find.byType(TeqliView).evaluate().isEmpty; i++) {
      await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 100)));
      await tester.pump(const Duration(milliseconds: 50));
    }
    expect(find.byType(TeqliView), findsOneWidget);
    await tester.tap(find.text('From editor'));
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
