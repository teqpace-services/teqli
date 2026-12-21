// What a design has to type in, the numbers it shows as words, and what it tells screen readers.
// Worked out as in bindings/web/player.js: see "Fields" in spec/README.md. MIT OR Apache-2.0.

import 'dart:math' as math;

import 'package:flutter/widgets.dart' show Matrix4, MatrixUtils, Offset, Rect;

import 'core.dart';
import 'paint.dart' show clippersOf, matrixOf;

double _n(Object? v, [double or = 0]) => v is num && v.isFinite ? v.toDouble() : or;
int _whole(Object? v) => _n(v).clamp(0, 1e6).toInt();
Map _map(Object? v) => v is Map ? v : const {};
String? _text(Object? v) => v is String ? v : null;
String _first(List<Object?> all) => all.whereType<String>().firstWhere((s) => s.isNotEmpty, orElse: () => '');
bool _has(String v, String pattern, {bool unicode = false}) => RegExp('^(?:$pattern)\$', unicode: unicode).hasMatch(v);
String _grouped(String digits) => digits.replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');

/// What a node with `counts` shows for the input's value: before + number + after.
String countText(Map counts, double value) {
  if (counts['as'] == 'time') {
    final n = (value.isFinite ? value : 0) * _n(counts['times'], 100);
    final all = math.min(1e12, (n.abs() + 1e-9).floorToDouble()).toInt(), h = all ~/ 3600, m = all ~/ 60 % 60;
    String two(int v) => '$v'.padLeft(2, '0');
    return '${_text(counts['before']) ?? ''}${n < 0 && all > 0 ? '-' : ''}${h > 0 ? '$h:${two(m)}' : '$m'}:${two(all % 60)}'
        '${_text(counts['after']) ?? ''}';
  }
  final places = math.min(6, _whole(counts['places']));
  final n = (value.isFinite ? value : 0) * _n(counts['times'], 100);
  final digits = math.min(1e15, (n.abs() * math.pow(10, places) + 0.5).floorToDouble()).toInt().toString();
  final all = digits.padLeft(places + 1, '0'), cut = all.length - places;
  return '${_text(counts['before']) ?? ''}${n < 0 && digits != '0' ? '-' : ''}${_grouped(all.substring(0, cut))}'
      '${places > 0 ? '.${all.substring(cut)}' : ''}${_text(counts['after']) ?? '%'}';
}

/// A node to type in, and what has been typed.
class Field {
  Field(this.i, Map node, this.def)
      : id = '${node['id'] ?? ''}',
        kind = _text(def['kind']) ?? 'text',
        hint = _text(def['hint']) ?? _text(_map(node['look'])['text']) ?? '' {
    label = _first([def['label'], hint, node['name'], id]);
    value = plain(_text(def['value']) ?? '');
  }
  final int i;
  final String id, kind, hint;
  final Map def;
  late final String label;
  late String value;
  bool wrong = false, focused = false;

  /// A control shows what is typed. Without one, the drawing does.
  bool controlled = false;
  List<int> _over = const [];

  bool get isNumber => kind == 'number' || kind == 'amount';
  int get max => _whole(def['max']);

  /// The value for what was typed or pasted: plain digits for an amount, whatever it looked like.
  String plain(String typed) {
    var v = typed, left = max > 0 ? max : 1 << 30;
    if (kind == 'date') {
      final d = _has(v, r'\d{4}-\d\d-\d\d') ? DateTime.tryParse('${v}T00:00:00Z') : null;
      return d != null && d.toIso8601String().startsWith(v) ? v : '';
    }
    if (isNumber || kind == 'code' || kind == 'phone') {
      v = v.replaceAllMapped(RegExp('[\u0660-\u0669\u06F0-\u06F9]'), (m) => '${m[0]!.codeUnitAt(0) & 15}');
    }
    if (kind == 'code') v = v.replaceAll(RegExp(r'\s'), '');
    if (!isNumber) return v.length > left ? v.substring(0, left) : v;
    final minus = kind == 'number' && v.trimLeft().startsWith('-') ? '-' : '';
    v = v.replaceAllMapped(RegExp(r'[^.]', dotAll: true), (m) => _has(m[0]!, '[0-9]') && left-- > 0 ? m[0]! : '');
    final dot = v.indexOf('.');
    final start = (dot < 0 ? v : v.substring(0, dot)).replaceFirst(RegExp(r'^0+(?=\d)'), '');
    return dot < 0 ? '$minus$start' : '$minus${start.isEmpty ? '0' : start}.${v.substring(dot).replaceAll('.', '')}';
  }

  /// What the field shows: an amount gets its currency and thousands separators.
  String shown([String? of]) {
    final v = of ?? value;
    if (kind != 'amount' || v.isEmpty) return v;
    final [whole, ...rest] = v.split('.');
    return '${_text(def['currency']) ?? ''}${_grouped(whole)}${rest.isEmpty ? '' : '.${rest.first}'}';
  }

  /// Whether it's all right. Empty is, unless the field is required.
  bool get fits {
    if (value.trim().isEmpty) return def['required'] != true;
    final ok = switch (kind) {
      'email' => _has(value, r'[^\s@]+@[^\s@]+\.[^\s@.]{2,}'),
      'number' || 'amount' => _has(value, r'-?\d+(\.\d+)?'),
      'phone' => _has(value, r'\+?[\d\s().-]+') && RegExp(r'\d').allMatches(value).length >= 5 && RegExp(r'\d').allMatches(value).length <= 15,
      'code' => max == 0 || value.length == max,
      _ => true,
    };
    final pattern = _text(def['pattern']) ?? '';
    if (!ok || pattern.isEmpty) return ok;
    try {
      return _has(value, pattern, unicode: true);
    } on FormatException {
      return true; // a pattern nobody can read can't be failed
    }
  }

  /// What the text should become after an edit that left it as [typed], and where the caret goes.
  ({String text, int caret, String value}) retype(String typed, int caret) {
    var raw = typed;
    caret = caret.clamp(0, raw.length);
    // On many keyboards the decimal key is a comma.
    if (isNumber && caret > 0 && raw.length == shown().length + 1 && !value.contains('.') && raw[caret - 1] == ',') {
      raw = raw.replaceRange(caret - 1, caret, '.');
    }
    final v = plain(raw), text = shown(v);
    if (!isNumber || text == raw) return (text: text, caret: math.min(caret, text.length), value: v);
    // The same digits stay to the left of the caret.
    final counts = RegExp('[0-9\u0660-\u0669\u06F0-\u06F9.-]');
    var left = counts.allMatches(raw.substring(0, caret)).length;
    var at = kind == 'amount' && text.isNotEmpty ? (_text(def['currency']) ?? '').length : 0;
    while (left > 0 && at < text.length) {
      if (counts.hasMatch(text[at++])) left--;
    }
    return (text: text, caret: at, value: v);
  }
}

/// What a node is to a screen reader.
class Part {
  Part._(this.i, this.access, this.role, this.label, this.press, this.slides);
  final int i;
  final Map access;
  final String role, label;
  final bool press;
  final String? slides;
  String? get value => _text(access['value']) ?? slides;

  static Part? of(int i, Map n) {
    final access = _map(n['access']), rules = _map(n['behavior'])['rules'];
    final press = rules is List && rules.any((r) => _map(_map(r)['when']).containsKey('press'));
    final slides = _text(_map(n['drag'])['input']), asked = _text(access['role']) ?? '';
    if (asked == 'none' || n['field'] is Map) return null;
    final role = [
      asked,
      if (press) 'button',
      if (slides != null) 'slider',
      if (access['value'] != null) 'progress',
      if (access['label'] != null) 'group',
      '',
    ].firstWhere((r) => r.isNotEmpty, orElse: () => '');
    if (role.isEmpty) return null;
    return Part._(i, access, role, _first([access['label'], _map(n['look'])['text'], n['name'], n['id']]), press, slides);
  }
}

/// What a screen reader hears of a part. It's only built again when one of these changes.
typedef Heard = ({Part part, String label, bool? on, bool off, double? amount, String? value});

/// Words the drawing shows instead of the design's own. [typed]: cut off at the box. [long]: on lines from the top.
typedef Words = ({String text, String? color, bool typed, bool long});

/// The fields of a scene, and the rest of what isn't in the core.
class SceneForm {
  SceneForm(this._scene) {
    final nodes = _scene.nodes;
    final at = {for (var i = nodes.length - 1; i >= 0; i--) nodes[i]['id']: i};
    final masks = {for (final n in nodes) if (at[n['mask']] case final int m) m};
    _parents = [for (final n in nodes) at[_map(n['rig'])['parent']]];
    for (final (i, n) in nodes.indexed) {
      if (n['counts'] case final Map c) _counts[i] = c;
      if (Part.of(i, n) case final p?) parts.add(p);
      if (n['drag'] is Map || n['scroll'] is String) drags = true;
      final def = n['field'];
      if (def is! Map || masks.contains(i)) continue;
      final f = Field(i, n, def);
      // What may lie on top of it: things that stop presses, and things you can't see through.
      bool solid(int j) =>
          nodes[j]['type'] != 'group' && nodes[j]['type'] != 'text' && ['fill', 'gradient', 'image'].any((k) => _look(j)[k] != null);
      f._over = [
        for (var j = i + 1; j < nodes.length; j++)
          if (!_attached(j, i) && !masks.contains(j) && (nodes[j]['stops'] == true || solid(j))) j,
      ];
      fields.add(f);
      _typing[i] = f;
      _tell(f);
    }
  }
  static const check = 'teqli-check';
  static const _unseen = 0.02; // fainter than this counts as not there

  final TeqliScene _scene;
  final fields = <Field>[], parts = <Part>[];
  final _counts = <int, Map>{}, _typing = <int, Field>{};
  late final List<int?> _parents;

  /// Documents with something to drag or scroll let the page around them scroll from everywhere else.
  bool drags = false;

  /// Events waiting to be heard, and the field that wants the focus after a check.
  final said = <String>[];
  Field? goTo;
  final _was = <int, double>{}, _showed = <int>{};
  bool _listened = false;

  Map _look(int i) => _map(_scene.nodes[i]['look']);
  bool _attached(int i, int to) {
    int? at = i;
    for (var depth = 0; at != null && depth <= _parents.length; depth++) {
      if (at == to) return true;
      at = _parents[at];
    }
    return false;
  }

  Field? field(String id) => fields.where((f) => f.id == id).firstOrNull;

  // ---- typing

  void type(Field f, String value, {bool quietly = false}) {
    if (value == f.value) return;
    f.value = value;
    if (f.wrong && f.fits) f.wrong = false;
    if (!quietly) said.add('${f.id}:changed');
    _tell(f);
  }

  void focus(Field f, bool on) {
    if (on == f.focused) return;
    f.focused = on;
    if (!on) f.wrong = !f.fits;
    _tell(f);
  }

  void _tell(Field f) {
    _scene.setInput('${f.id}.focused', f.focused);
    _scene.setInput('${f.id}.filled', f.value.isNotEmpty);
    _scene.setInput('${f.id}.wrong', f.wrong);
  }

  /// Check every field that shows. Marks the wrong ones; the first of them gets the focus.
  bool checkAll() {
    goTo = null;
    for (final f in fields) {
      f.wrong = !isOff(f) && _shows(f.i) && !f.fits;
      if (f.wrong) goTo ??= f;
      _tell(f);
    }
    return goTo == null;
  }

  /// The same design again, in other colours: keep what was typed.
  void take(SceneForm old) {
    for (final f in old.fields) {
      final mine = field(f.id);
      if (mine == null || mine.kind != f.kind) continue;
      mine
        ..value = f.value
        ..wrong = f.wrong;
      _tell(mine);
    }
  }

  bool isOff(Field f) => (_scene.input('${f.id}.off') ?? 0) != 0;

  /// A password shows what is typed while its `.shown` input is on.
  bool isShown(Field f) => f.kind == 'password' && (_scene.input('${f.id}.shown') ?? 0) != 0;
  bool _shows(int i) => _scene.node(i).opacity >= _unseen;

  /// The part of a field's box that can be seen, around its centre, or null when it's faded, covered or cut away.
  Rect? place(Field f) {
    final v = _scene.node(f.i);
    if (v.opacity < _unseen) return null;
    Rect box(int j) => Rect.fromCenter(center: Offset.zero, width: _n(_look(j)['width']), height: _n(_look(j)['height']));
    Rect drawn(int j) => MatrixUtils.transformRect(Matrix4.fromFloat64List(matrixOf(_scene.node(j))), box(j));
    final me = drawn(f.i);
    for (final j in f._over) {
      final o = _scene.node(j), look = _look(j), r = drawn(j);
      if (o.opacity < _unseen) continue;
      if (_scene.nodes[j]['stops'] == true) {
        if (r.overlaps(me)) return null;
      } else if (o.opacity * (look['gradient'] != null || look['image'] != null ? 1 : o.fill.a) > 0.9) {
        if (r.left <= me.left && r.top <= me.top && r.right >= me.right && r.bottom >= me.bottom) return null;
      }
    }
    final back = Matrix4.tryInvert(Matrix4.fromFloat64List(matrixOf(v)));
    if (back == null) return null;
    var cut = box(f.i);
    for (final j in clippersOf(_scene)[f.i]) {
      cut = cut.intersect(MatrixUtils.transformRect(back, drawn(j)));
    }
    return cut.width <= 0 || cut.height <= 0 ? null : cut;
  }

  Words? words(int i) {
    if (_counts[i] case final c?) {
      return (text: countText(c, _scene.input('${c['input']}') ?? 0), color: null, typed: false, long: false);
    }
    final f = _typing[i];
    if (f == null) return null;
    final long = f.kind == 'long';
    if (f.value.isEmpty) {
      // Hints without a colour of their own get the text's, at 55%.
      final ink = _text(_look(i)['textColor']) ?? '#1D1B29', faint = '${ink.length > 7 ? ink.substring(0, 7) : ink}8C';
      return (text: f.hint, color: _text(f.def['hintColor']) ?? faint, typed: f.hint != _look(i)['text'] || long, long: long);
    }
    if (f.controlled) return (text: '', color: null, typed: true, long: false);
    return (text: f.kind == 'password' && !isShown(f) ? '\u2022' * f.value.length : f.shown(), color: null, typed: true, long: long);
  }

  // ---- screen readers

  /// The parts that can be reached now, in order: only those of a dialog while one is open.
  List<Heard> heard() {
    final dialogs = parts.where((p) => p.role == 'dialog'), open = dialogs.where((p) => _shows(p.i)).lastOrNull;
    final shut = [for (final p in dialogs) if (!_shows(p.i)) p.i];
    bool can(Part p) =>
        !_scene.hidden(p.i) &&
        (_shows(p.i) || p.press) &&
        !shut.any((d) => _attached(p.i, d)) &&
        (open == null || _attached(p.i, open.i));
    return [
      for (final p in parts)
        if (can(p)) (part: p, label: _label(p), on: _on(p), off: isShut(p), amount: _amount(p), value: _valueText(p)),
    ];
  }

  double? _input(Object? id) => id is String ? _scene.input(id) : null;
  String _label(Part p) => p.access['label'] == null && _counts[p.i] != null ? words(p.i)!.text : p.label;
  bool? _on(Part p) {
    final v = _input(p.access['checked']), it = p.access['is'];
    return v == null ? null : (it is num ? v == it : v != 0);
  }

  /// Its `access.off` input says it can't be used.
  bool isShut(Part p) => (_input(p.access['off']) ?? 0) != 0;
  double? _amount(Part p) => p.role == 'progress' || p.role == 'slider' || p.slides != null ? _input(p.value)?.clamp(0.0, 1.0) : null;
  String? _says(Part p, double v) => _text(_map(p.access['says'])[v == v.floorToDouble() && v.abs() < 1e9 ? '${v.toInt()}' : '$v']);
  String? _valueText(Part p) {
    final v = _input(p.value), amount = _amount(p);
    return (v == null ? null : _says(p, v)) ?? (amount == null ? null : percent(amount));
  }

  static String percent(double v) => '${(v.clamp(0, 1) * 100).round()}%';

  /// What should be read out since the last time: numbers with words of their own, and alerts that came up.
  List<String> news() {
    final out = <String>[];
    for (final p in parts) {
      final seen = _shows(p.i) && !_scene.hidden(p.i);
      final v = p.access['says'] is Map ? _input(p.value) : null;
      if (v != null && v != _was[p.i]) {
        _was[p.i] = v;
        final say = _says(p, v);
        if (_listened && seen && say != null) out.add(say);
      }
      if (p.role == 'alert' || p.role == 'status') {
        if (!seen) {
          _showed.remove(p.i);
        } else if (_showed.add(p.i) && _listened) {
          out.add(_label(p));
        }
      }
    }
    _listened = true;
    return out;
  }

  /// Where a slider goes from here: one stop further, or a twentieth.
  double next(Part p, int by) {
    final v = _input(p.slides) ?? 0, gaps = _whole(_map(_scene.nodes[p.i]['drag'])['steps']) - 1;
    return (gaps > 0 ? ((v * gaps).round() + by) / gaps : ((v + by / 20) * 1e6).round() / 1e6).clamp(0.0, 1.0);
  }

  void slide(Part p, int by) {
    final to = next(p, by);
    if (isShut(p) || to == _input(p.slides)) return;
    _scene.setInput(p.slides!, to);
    said.add('${_scene.nodes[p.i]['id']}:dropped');
  }
}
