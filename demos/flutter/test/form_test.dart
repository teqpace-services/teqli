// Fields, dragging and numbers as words, on the two screens of demos/web/sign-up.teq.json.
// Run with: TEQLI_LIB=../../target/release/libteqli.dylib flutter test
import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:teqli/src/form.dart';
import 'package:teqli/src/paint.dart' show writtenCuts;
import 'package:teqli/teqli.dart';

TeqliScene screen(String id) {
  final doc = jsonDecode(File('../web/sign-up.teq.json').readAsStringSync()) as Map<String, dynamic>;
  for (final s in doc['screens'] as List) {
    if (s['board']['id'] == id) doc.addAll(s as Map<String, dynamic>);
  }
  doc.remove('screens');
  return Teqli.instance.load(jsonEncode(doc));
}

Map<String, dynamic> file(List<Object> nodes, [List<Object> inputs = const [], List<Object> tokens = const []]) => {
  'format': 'teq',
  'formatVersion': '0.0.6',
  'board': {'id': 'b', 'width': 100, 'height': 100},
  'inputs': inputs,
  'tokens': tokens,
  'nodes': nodes,
};
Field field(Map def) => Field(0, const {'id': 'f', 'look': {}}, def);

void main() {
  final skip = Platform.environment['TEQLI_LIB'] == null ? 'set TEQLI_LIB to the host build of libteqli' : null;

  test('words write themselves in', () {
    const lines = ['Hello there', 'Ada Obi'];
    expect(writtenCuts(lines, 0, null), [0, 0]);
    // 16 letters, so half is 8: "Hello the".
    expect(writtenCuts(lines, 0.5, null), [9, 0]);
    expect(writtenCuts(lines, 1, null), [11, 7]);
    // Four words: a little more than half shows two of them, the whole of the first line.
    expect(writtenCuts(lines, 0.6, 'words'), [11, 0]);
    expect(writtenCuts(lines, 0.75, 'words'), [11, 3]);
  });

  test('numbers as words', () {
    expect(countText({}, 0.25), '25%');
    expect(countText({'times': 250000, 'before': '₦', 'after': ''}, 0.5), '₦125,000');
    expect(countText({'times': 1, 'places': 2, 'after': ''}, -1234.5), '-1,234.50');
    expect(countText({'times': 1, 'places': 1, 'after': ''}, -0.01), '0.0');
    expect(countText({}, double.nan), '0%');
    // Time: the number is seconds.
    expect(countText({'as': 'time', 'times': 220}, 0.3), '1:06');
    expect(countText({'as': 'time', 'times': 1}, 3725), '1:02:05');
    expect(countText({'as': 'time', 'times': 1, 'after': ' left'}, 59.99), '0:59 left');
    expect(countText({'as': 'time', 'times': 1}, -65), '-1:05');
    expect(countText({'as': 'time'}, double.nan), '0:00');
  });

  test('what is typed becomes a value', () {
    final amount = field({'kind': 'amount', 'currency': '₦', 'max': 9});
    final typed = {'₦25,000': '25000', '007': '7', '00': '0', '.5': '0.5', '1.2.3': '1.23', '١٢٣': '123', '12345678901': '123456789'};
    typed.forEach((from, to) => expect(amount.plain(from), to, reason: from));
    expect(amount.retype('2500', 4).text, '₦2,500');
    expect(amount.retype('₦2,5000', 7).caret, 7);
    expect(field({'kind': 'number'}).plain('-4.2'), '-4.2');
    expect(field({'kind': 'code', 'max': 6}).plain('12 34 567'), '123456');
    expect(field({'kind': 'date'}).plain('2026-02-31'), '');
    expect(field({'kind': 'date'}).plain('2026-02-28'), '2026-02-28');
  });

  test('what fits', () {
    bool fits(Map def, String v) => field({...def, 'value': v}).fits;
    expect(fits({'kind': 'email'}, ''), isTrue);
    expect(fits({'kind': 'email', 'required': true}, '  '), isFalse);
    expect(fits({'kind': 'email'}, 'ada@mail.com'), isTrue);
    expect(fits({'kind': 'email'}, 'ada@mail'), isFalse);
    expect(fits({'kind': 'phone'}, '+234 801 234 5678'), isTrue);
    expect(fits({'kind': 'phone'}, '12'), isFalse);
    expect(fits({'kind': 'code', 'max': 6}, '123'), isFalse);
    expect(fits({'kind': 'text', 'pattern': 'a|b'}, 'ab'), isFalse);
    expect(fits({'kind': 'text', 'pattern': '('}, 'x'), isTrue);
  });

  test('a link that checks marks the wrong ones', () {
    final s = screen('form');
    expect(s.values.length, 6);
    expect(s.setValue('email', 'ada@mail'), isTrue);
    expect([s.input('email.filled'), s.input('email.wrong')], [1, 0]);
    expect([...s.pointerDown(195, 680), ...s.pointerUp(195, 680)], isEmpty, reason: "what the check does is ours, not the app's");
    expect([s.input('email.wrong'), s.input('name.wrong'), s.form.goTo?.id], [1, 1, 'name']);
    s.setValue('email', 'ada@mail.com');
    s.setValue('name', 'Ada');
    s.setValue('secret', 'long enough');
    expect(s.input('email.wrong'), 0);
    expect(s.check(), isTrue);
    expect(s.value('nobody'), isNull);
    expect(s.setValue('nobody', 'x'), isFalse);
    s.dispose();
  }, skip: skip);

  test('dark colours reach states and hints, and tabs share a number', () {
    const box = {'x': 5, 'y': 5, 'width': 10, 'height': 10, 'fill': '#111111'};
    final dark = Teqli.instance.load(
      jsonEncode(
        file(
          [
            {
              'id': 'a', 'type': 'rect', 'look': box, 'states': {'on': {'fill': '#111111'}}, 'field': {'hintColor': '#111111'}, //
              'tokens': {'states.on.fill': 'c', 'hintColor': 'c', 'words': 'w', 'shadow': 's', 'states.gone.fill': 'c'},
            },
          ],
          [],
          [
            {'id': 'c', 'name': 'c', 'type': 'color', 'value': '#111111', 'dark': '#EEEEEE'},
            {'id': 'w', 'name': 'w', 'type': 'words', 'value': {}, 'dark': {'fontSize': 20}},
            {'id': 's', 'name': 's', 'type': 'shadow', 'value': {}, 'dark': {'blur': 7}},
          ],
        ),
      ),
      dark: true,
    );
    final n = dark.nodes.single;
    expect(n['look'], {...box, 'shadow': {'blur': 7}});
    expect(n['states'], {'on': {'fill': '#EEEEEE'}});
    expect(n['field'], {'hintColor': '#EEEEEE'});
    dark.dispose();

    Map tab(int i) => {'id': 't$i', 'type': 'rect', 'look': box, 'access': {'role': 'tab', 'checked': 'tab', 'is': i, if (i == 2) 'off': 'shut'}};
    final s = Teqli.instance.load(jsonEncode(file([tab(0), tab(2)], [{'id': 'tab', 'type': 'number'}, {'id': 'shut', 'type': 'boolean', 'default': true}])));
    expect([for (final h in s.form.heard()) (h.on, h.off)], [(true, false), (false, true)]);
    s.setInput('tab', 2);
    s.setInput('shut', false);
    expect([for (final h in s.form.heard()) (h.on, h.off)], [(false, false), (true, false)]);
    s.dispose();
  }, skip: skip);

  Future<TeqliController> show(WidgetTester tester, TeqliScene scene, List<String> heard, {Widget Function(Widget)? around}) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final controller = TeqliController(), view = TeqliView(scene: scene, controller: controller, onEvent: heard.add);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: around?.call(view) ?? RepaintBoundary(child: view))));
    await tester.pump(const Duration(milliseconds: 300));
    return controller;
  }

  testWidgets('typing in the real controls', (tester) async {
    final heard = <String>[], scene = screen('form'), c = await show(tester, scene, heard);
    final fields = find.byType(TextField);
    expect(fields, findsNWidgets(6));
    expect(tester.getCenter(fields.first).dy, closeTo(190, 1));
    Future<void> settle() => tester.pump(const Duration(milliseconds: 200));
    await tester.tapAt(const Offset(195, 260));
    await settle();
    tester.testTextInput.enterText('ada@mail');
    await settle();
    expect(c.value('email'), 'ada@mail');
    expect([c.input('email.focused'), c.input('email.wrong')], [1, 0]);
    await tester.enterText(fields.at(3), '25000');
    await settle();
    expect(tester.widget<TextField>(fields.at(3)).controller!.text, '₦25,000');
    expect(c.values['amount'], '25000');
    expect([c.input('email.focused'), c.input('email.wrong')], [0, 1]);
    expect(heard, containsAll(['email:changed', 'amount:changed']));
    await tester.enterText(fields.at(0), 'Ada');
    heard.clear();
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await settle();
    expect(heard, ['name:done']);
    expect(c.input('email.focused'), 1);
    await tester.enterText(fields.at(5), 'Two\nlines');
    c.setValue('secret', 'short');
    expect(c.check(), isFalse);
    await tester.pump(const Duration(milliseconds: 600));
    expect(c.input('email.focused'), 1, reason: 'the first that is wrong');
    expect(find.bySemanticsLabel('Continue'), findsOneWidget);
    // The calendar, and the date it gives.
    await tester.tapAt(const Offset(195, 470));
    await tester.pumpAndSettle();
    await tester.tap(find.text('OK'));
    await tester.pumpAndSettle();
    expect(c.value('birth'), matches(r'^\d{4}-\d\d-\d\d$'));
    if (Platform.environment['TEQLI_SHOTS'] case final shots?) {
      await tester.runAsync(() async {
        final image = await tester.renderObject<RenderRepaintBoundary>(find.ancestor(of: find.byType(TeqliView), matching: find.byType(RepaintBoundary)).first).toImage(pixelRatio: 2);
        File('$shots/form-flutter.png').writeAsBytesSync((await image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List());
      });
    }
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);

  testWidgets('dragging sets a value and the page still scrolls', (tester) async {
    final heard = <String>[], scene = screen('home'), scroll = ScrollController();
    final c = await show(tester, scene, heard, around: (view) => ListView(controller: scroll, children: [view, const SizedBox(height: 900)]));
    await tester.timedDragFrom(const Offset(115, 300), const Offset(85, 60), const Duration(milliseconds: 200));
    await tester.pump(const Duration(seconds: 1));
    expect(c.input('goal'), 0.5);
    expect(heard, containsAll(['knob:picked', 'knob:dropped']));
    expect(scroll.offset, 0);
    await tester.tapAt(const Offset(110, 420));
    await tester.pump(const Duration(milliseconds: 300));
    expect(heard, contains('card:tapped'));
    await tester.timedDragFrom(const Offset(195, 600), const Offset(0, -200), const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 300));
    expect(scroll.offset, greaterThan(50));
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);

  testWidgets('a list scrolls inside the design, and frosted glass draws', (tester) async {
    final rows = [
      for (var i = 0; i < 6; i++)
        {'id': 'row$i', 'type': 'rect', 'look': {'x': 195, 'y': 140 + i * 80, 'width': 360, 'height': 70, 'fill': i.isOdd ? '#E6E0FF' : '#C9BDFF'}, 'rig': {'parent': 'list'}},
    ];
    final doc = {
      ...file([
        {'id': 'list', 'type': 'frame', 'look': {'x': 195, 'y': 200, 'width': 380, 'height': 200}, 'clip': true, 'scroll': 'y'},
        ...rows,
        {'id': 'glass', 'type': 'rect', 'look': {'x': 195, 'y': 200, 'width': 300, 'height': 100, 'fill': '#FFFFFF55', 'backBlur': 12}},
      ]),
      'formatVersion': '0.0.7',
      'board': {'id': 'b', 'width': 390, 'height': 400},
    };
    final heard = <String>[], scene = Teqli.instance.load(jsonEncode(doc)), scroll = ScrollController();
    final c = await show(tester, scene, heard, around: (view) => ListView(controller: scroll, children: [view, const SizedBox(height: 900)]));
    await tester.timedDragFrom(const Offset(195, 280), const Offset(0, -140), const Duration(milliseconds: 300));
    await tester.pump(const Duration(seconds: 1));
    expect(c.input('list.scroll'), greaterThan(100));
    expect(scroll.offset, 0, reason: 'the page stays while the list moves');
    expect(heard, contains('list:scrolled'));
    await tester.timedDragFrom(const Offset(195, 380), const Offset(0, -200), const Duration(milliseconds: 200));
    await tester.pump(const Duration(milliseconds: 300));
    expect(scroll.offset, greaterThan(50), reason: 'outside the list, the page scrolls');
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);

  testWidgets('a screen taller than it shows scrolls, and tabs stay', (tester) async {
    final doc = {
      ...file([
        {'id': 'card', 'type': 'rect', 'look': {'x': 195, 'y': 500, 'width': 300, 'height': 200, 'fill': '#C9BDFF'}},
        {'id': 'tabs', 'type': 'rect', 'look': {'x': 195, 'y': 760, 'width': 390, 'height': 80, 'fill': '#222222'}, 'fixed': true},
      ]),
      'formatVersion': '0.0.7',
      'board': {'id': 'b', 'width': 390, 'height': 1400, 'scroll': 800},
    };
    final scene = Teqli.instance.load(jsonEncode(doc)), c = await show(tester, scene, []);
    expect(tester.getSize(find.byType(TeqliView)).height, closeTo(800, 1));
    await tester.timedDragFrom(const Offset(195, 500), const Offset(0, -300), const Duration(milliseconds: 300));
    await tester.pump(const Duration(seconds: 2));
    final top = c.input('screen.scroll')!;
    expect(top, greaterThan(250));
    expect(scene.node(0).y, closeTo(500 - top, 1));
    expect(scene.node(1).y, closeTo(760, 1));
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);

  testWidgets('a press buzzes and clicks only when the design says so', (tester) async {
    final calls = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (m) async {
      if (!m.method.startsWith('SystemChrome')) calls.add('${m.method} ${m.arguments}');
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    final doc = {
      ...file([
        {'id': 'go', 'type': 'rect', 'look': {'x': 195, 'y': 300, 'width': 300, 'height': 100},
         'behavior': {'rules': [{'when': {'press': true}, 'then': [{'feel': 'done'}, {'emit': 'go'}]}]}},
      ]),
      'formatVersion': '0.0.7',
      'board': {'id': 'b', 'width': 390, 'height': 600},
      'feel': {'buzz': true, 'sound': true},
    };
    final heard = <String>[], scene = Teqli.instance.load(jsonEncode(doc));
    await show(tester, scene, heard);
    await tester.tapAt(const Offset(195, 300));
    await tester.pump(const Duration(milliseconds: 300));
    expect(heard, ['go:go'], reason: 'the app hears only its own');
    expect(calls, ['HapticFeedback.vibrate HapticFeedbackType.mediumImpact', 'SystemSound.play SystemSoundType.click']);
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);

  testWidgets('screen readers find only the open dialog', (tester) async {
    final semantics = tester.ensureSemantics(), scene = screen('home'), c = await show(tester, scene, []);
    final goal = find.bySemanticsLabel('Goal');
    expect(goal, findsNWidgets(2)); // the bar and the knob
    expect(find.bySemanticsLabel('Delete your goal?'), findsNothing);
    tester.semantics.increase(find.semantics.byAction(SemanticsAction.increase));
    await tester.pump(const Duration(milliseconds: 300));
    expect(c.input('goal'), 0.5);
    c.setInput('ask', true);
    for (var i = 0; i < 60; i++) {
      await tester.pump(const Duration(milliseconds: 16));
    }
    expect(goal, findsNothing);
    expect(find.bySemanticsLabel('Delete your goal?'), findsOneWidget);
    semantics.dispose();
    await tester.pumpWidget(const SizedBox());
    scene.dispose();
  }, skip: skip != null);
}
