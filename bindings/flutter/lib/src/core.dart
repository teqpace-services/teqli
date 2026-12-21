// Teqli Flutter runtime: dart:ffi over the core's C ABI
// (bindings/ffi/include/teqli.h). MIT OR Apache-2.0.

import 'dart:convert';
import 'dart:ffi';
import 'dart:io';
import 'dart:ui' show Color;

import 'package:ffi/ffi.dart';

import 'form.dart';

typedef _Load = Pointer<Void> Function(Pointer<Uint8>, int);
typedef _LoadC = Pointer<Void> Function(Pointer<Uint8>, Size);
typedef _Step = int Function(Pointer<Void>, double);
typedef _StepC = Uint32 Function(Pointer<Void>, Float);
typedef _Ptr = void Function(Pointer<Void>, double, double, int);
typedef _PtrC = Void Function(Pointer<Void>, Float, Float, Uint32);
typedef _Down = int Function(Pointer<Void>, double, double);
typedef _DownC = Uint32 Function(Pointer<Void>, Float, Float);
typedef _Input = int Function(Pointer<Void>, Pointer<Uint8>, int, double);
typedef _InputC = Uint32 Function(Pointer<Void>, Pointer<Uint8>, Size, Double);
typedef _Idx = int Function(Pointer<Void>, Pointer<Uint8>, int);
typedef _IdxC = Int32 Function(Pointer<Void>, Pointer<Uint8>, Size);
typedef _Count = int Function(Pointer<Void>);
typedef _CountC = Uint32 Function(Pointer<Void>);
typedef _Len = int Function(Pointer<Void>);
typedef _LenC = Size Function(Pointer<Void>);
typedef _NodeLen = int Function(Pointer<Void>, int);
typedef _NodeLenC = Size Function(Pointer<Void>, Uint32);
typedef _Out = Pointer<Float> Function(Pointer<Void>);
typedef _Text = Pointer<Uint8> Function(Pointer<Void>);
typedef _Free = void Function(Pointer<Void>);
typedef _FreeC = Void Function(Pointer<Void>);
typedef _Pers = int Function(Pointer<Void>, int, double, double, double, double, double);
typedef _PersC = Uint32 Function(Pointer<Void>, Uint32, Float, Float, Float, Float, Float);
typedef _GetPers = int Function(Pointer<Void>, int, Pointer<Float>);
typedef _GetPersC = Uint32 Function(Pointer<Void>, Uint32, Pointer<Float>);
typedef _Preset = int Function(Pointer<Void>, int, Pointer<Uint8>, int);
typedef _PresetC = Uint32 Function(Pointer<Void>, Uint32, Pointer<Uint8>, Size);
typedef _Name = int Function(Pointer<Void>, Pointer<Uint8>, int);
typedef _NameC = Uint32 Function(Pointer<Void>, Pointer<Uint8>, Size);
typedef _At = int Function(Pointer<Void>, double, double);
typedef _AtC = Int32 Function(Pointer<Void>, Float, Float);
typedef _NodeIs = int Function(Pointer<Void>, int);
typedef _NodeIsC = Uint32 Function(Pointer<Void>, Uint32);
typedef _Held = int Function(Pointer<Void>);
typedef _HeldC = Int32 Function(Pointer<Void>);
typedef _Value = double Function(Pointer<Void>, Pointer<Uint8>, int);
typedef _ValueC = Double Function(Pointer<Void>, Pointer<Uint8>, Size);
typedef _ErrPtr = Pointer<Uint8> Function();
typedef _ErrLen = int Function();
typedef _ErrLenC = Size Function();
typedef _Stride = int Function();
typedef _StrideC = Uint32 Function();

/// The native library. On Android it ships in the APK; elsewhere set
/// TEQLI_LIB to its path (tests do this) or put it next to the app.
class Teqli {
  Teqli._(DynamicLibrary lib)
      : _load = lib.lookupFunction<_LoadC, _Load>('teqli_scene_load'),
        _free = lib.lookupFunction<_FreeC, _Free>('teqli_scene_free'),
        _step = lib.lookupFunction<_StepC, _Step>('teqli_scene_step'),
        _setPointer = lib.lookupFunction<_PtrC, _Ptr>('teqli_scene_set_pointer'),
        _pointerDown = lib.lookupFunction<_DownC, _Down>('teqli_scene_pointer_down'),
        _pointerUp = lib.lookupFunction<_DownC, _Down>('teqli_scene_pointer_up'),
        _draggableAt = lib.lookupFunction<_AtC, _At>('teqli_scene_draggable_at'),
        _dragged = lib.lookupFunction<_HeldC, _Held>('teqli_scene_dragged'),
        _hidden = lib.lookupFunction<_NodeIsC, _NodeIs>('teqli_scene_node_hidden'),
        _getInput = lib.lookupFunction<_ValueC, _Value>('teqli_scene_get_input'),
        _setInput = lib.lookupFunction<_InputC, _Input>('teqli_scene_set_input'),
        _nodeIndex = lib.lookupFunction<_IdxC, _Idx>('teqli_scene_node_index'),
        _nodeCount = lib.lookupFunction<_CountC, _Count>('teqli_scene_node_count'),
        _output = lib.lookupFunction<_Out, _Out>('teqli_scene_output'),
        _nextEvent = lib.lookupFunction<_LenC, _Len>('teqli_scene_next_event'),
        _nodeState = lib.lookupFunction<_NodeLenC, _NodeLen>('teqli_scene_node_state'),
        _textPtr = lib.lookupFunction<_Text, _Text>('teqli_text_ptr'),
        _setPersonality = lib.lookupFunction<_PersC, _Pers>('teqli_scene_set_personality'),
        _getPersonality = lib.lookupFunction<_GetPersC, _GetPers>('teqli_scene_get_personality'),
        _play = lib.lookupFunction<_NameC, _Name>('teqli_scene_play'),
        _stop = lib.lookupFunction<_NameC, _Name>('teqli_scene_stop'),
        _setPreset = lib.lookupFunction<_PresetC, _Preset>('teqli_scene_set_preset'),
        _errPtr = lib.lookupFunction<_ErrPtr, _ErrPtr>('teqli_last_error_ptr'),
        _errLen = lib.lookupFunction<_ErrLenC, _ErrLen>('teqli_last_error_len'),
        stride = lib.lookupFunction<_StrideC, _Stride>('teqli_output_stride')();

  static Teqli? _instance;

  static Teqli get instance => _instance ??= Teqli._(_open());

  static DynamicLibrary _open() {
    final path = Platform.environment['TEQLI_LIB'];
    if (path != null) return DynamicLibrary.open(path);
    if (Platform.isAndroid || Platform.isLinux) return DynamicLibrary.open('libteqli.so');
    if (Platform.isMacOS || Platform.isIOS) return DynamicLibrary.open('libteqli.dylib');
    if (Platform.isWindows) return DynamicLibrary.open('teqli.dll');
    throw UnsupportedError('No Teqli library for this platform');
  }

  final _Load _load;
  final _Free _free;
  final _Step _step;
  final _Ptr _setPointer;
  final _Down _pointerDown;
  final _Down _pointerUp;
  final _At _draggableAt;
  final _Held _dragged;
  final _NodeIs _hidden;
  final _Value _getInput;
  final _Input _setInput;
  final _Idx _nodeIndex;
  final _Count _nodeCount;
  final _Out _output;
  final _Len _nextEvent;
  final _NodeLen _nodeState;
  final _Text _textPtr;
  final _Pers _setPersonality;
  final _GetPers _getPersonality;
  final _Name _play;
  final _Name _stop;
  final _Preset _setPreset;
  final _ErrPtr _errPtr;
  final _ErrLen _errLen;
  final int stride;

  T _withString<T>(String s, T Function(Pointer<Uint8>, int) fn) {
    final bytes = utf8.encode(s);
    final p = calloc<Uint8>(bytes.isEmpty ? 1 : bytes.length);
    p.asTypedList(bytes.length).setAll(0, bytes);
    try {
      return fn(p, bytes.length);
    } finally {
      calloc.free(p);
    }
  }

  String _read(Pointer<Uint8> p, int len) => len == 0 ? '' : utf8.decode(p.asTypedList(len));

  /// Load a .teq v0 document. Throws [FormatException] with the core's reason.
  /// With [dark], the design's dark colours are used where it has them.
  TeqliScene load(String json, {bool dark = false}) {
    Map<String, dynamic>? doc;
    if (dark && json.contains('"tokens"')) {
      final read = jsonDecode(json);
      if (read is Map<String, dynamic>) json = jsonEncode(doc = _darkened(read));
    }
    if (json.contains('"check"')) {
      final read = doc ?? jsonDecode(json);
      if (read is Map<String, dynamic> && _checking(read)) json = jsonEncode(doc = read);
    }
    final h = _withString(json, _load);
    if (h == nullptr) throw FormatException(_read(_errPtr(), _errLen()));
    // Its fields say at once which of them are filled in.
    return TeqliScene._(this, h, doc ?? jsonDecode(json) as Map<String, dynamic>)..form;
  }
}

/// Pressing a link with `check` checks the fields: the core runs it as a reaction that tells us.
bool _checking(Map<String, dynamic> doc) {
  var found = false;
  for (final n in ((doc['nodes'] as List?) ?? const []).whereType<Map>()) {
    final link = n['link'];
    if (link is! Map || link['check'] != true) continue;
    final behavior = n['behavior'] is Map ? n['behavior'] as Map : const {}, rules = behavior['rules'];
    final tells = {
      'when': {'press': true},
      'then': [
        {'emit': SceneForm.check},
      ],
    };
    n['behavior'] = <String, dynamic>{
      ...behavior,
      'rules': [if (rules is List) ...rules, tells],
    };
    found = true;
  }
  return found;
}

/// A key is a look property, `states.<state>.<property>` for the look of one state, or `hintColor`.
Map<String, dynamic> _darkened(Map<String, dynamic> doc) {
  final values = {
    for (final t in ((doc['tokens'] as List?) ?? const []).whereType<Map>()) t['id']: t['dark'] ?? t['value'],
  };
  void put(Object? to, Object? from, [Object? states, Object? field]) {
    if (from is! Map) return;
    from.forEach((key, id) {
      final k = '$key', v = values[id], dot = k.lastIndexOf('.');
      // The editor follows these itself: what they stand for has no dark version of its own.
      if (v == null || const {'words', 'sides', 'ends', 'gap'}.contains(k) || (v is Map && k != 'shadow')) return;
      final Object? into;
      if (k == 'hintColor') {
        into = field;
      } else if (k.startsWith('states.')) {
        into = dot > 6 && states is Map ? states[k.substring(7, dot)] : null;
      } else {
        into = to;
      }
      if (into is Map) into[k.startsWith('states.') ? k.substring(dot + 1) : k] = v;
    });
  }

  final board = doc['board'];
  if (board is Map) put(board, board['tokens']);
  for (final n in ((doc['nodes'] as List?) ?? const []).whereType<Map>()) {
    put(n['look'], n['tokens'], n['states'], n['field']);
  }
  return doc;
}

/// One node's live values, as the core computed them this frame.
class TeqliNode {
  TeqliNode(List<double> f)
      : x = f[0],
        y = f[1],
        scaleX = f[2],
        scaleY = f[3],
        rotation = f[4],
        lookX = f[5],
        lookY = f[6],
        blink = f[7],
        interest = f[8],
        awake = f[9] != 0,
        opacity = f[10],
        fill = _color(f, 11),
        stroke = _color(f, 15),
        textColor = _color(f, 19),
        write = f.length > 23 ? f[23].clamp(0.0, 1.0) : 1.0;

  static Color _color(List<double> f, int i) =>
      Color.from(red: f[i], green: f[i + 1], blue: f[i + 2], alpha: f[i + 3]);
  final double x, y, scaleX, scaleY, rotation, lookX, lookY, blink, interest;
  final bool awake;

  /// Includes the opacity of everything it's attached to.
  final double opacity;
  final Color fill, stroke, textColor;

  /// How much of the words show, 0 to 1.
  final double write;
}

class Personality {
  const Personality(this.energy, this.curiosity, this.shyness, this.playfulness, this.calm);
  final double energy, curiosity, shyness, playfulness, calm;
}

class TeqliScene {
  TeqliScene._(this._t, this._h, this.doc) : nodeCount = _t._nodeCount(_h);

  final Teqli _t;
  Pointer<Void> _h;
  final Map<String, dynamic> doc;
  final int nodeCount;

  Map<String, dynamic> get board => doc['board'] as Map<String, dynamic>;
  List<Map<String, dynamic>> get nodes => _nodes;
  late final List<Map<String, dynamic>> _nodes = ((doc['nodes'] as List?) ?? const []).cast<Map<String, dynamic>>();

  /// Advance by [dt] seconds. Returns false once everything has settled.
  bool step(double dt) => _t._step(_h, dt) != 0;

  void setPointer(double x, double y, {bool present = true}) => _t._setPointer(_h, x, y, present ? 1 : 0);

  /// A press (touch-down) at (x, y). Returns the events it caused.
  List<String> pointerDown(double x, double y) {
    _t._pointerDown(_h, x, y);
    return events();
  }

  /// The press ended. Lets go of what was dragged; call it once for every [pointerDown]. Returns the events it caused.
  List<String> pointerUp(double x, double y) {
    _t._pointerUp(_h, x, y);
    return events();
  }

  /// The node a press here would pick up, or -1.
  int draggableAt(double x, double y) => _t._draggableAt(_h, x, y);

  /// The node being dragged now, or -1.
  int get dragged => _t._dragged(_h);

  /// Whether a node has faded out, so it can't be pressed.
  bool hidden(int i) => _t._hidden(_h, i) != 0;

  /// Told of each buzz (`teqli-buzz`) and sound (`teqli-sound`) the design asks for. `TeqliView` makes them.
  void Function(String what, String kind)? onFeel;

  /// Take the events waiting since the last call (rules can emit between presses).
  List<String> events() {
    final events = <String>[];
    for (int n; (n = _t._nextEvent(_h)) > 0;) {
      final e = _t._read(_t._textPtr(_h), n);
      final cut = e.indexOf(':'), from = cut < 0 ? '' : e.substring(0, cut);
      if (e.endsWith(':${SceneForm.check}')) {
        form.checkAll();
      } else if (from == 'teqli-buzz' || from == 'teqli-sound') {
        // Buzzes and sounds go to the view, not the app.
        onFeel?.call(from, e.substring(cut + 1));
      } else {
        events.add(e);
      }
    }
    events.addAll(form.said);
    form.said.clear();
    return events;
  }

  /// An input's value now, whether the app or the design set it. Booleans are 0 or 1; null if there is no such input.
  double? input(String id) {
    final v = _t._withString(id, (p, n) => _t._getInput(_h, p, n));
    return v.isNaN ? null : v;
  }

  /// The fields, and other things the core leaves to the player. Not part of the public API.
  late final SceneForm form = SceneForm(this);

  /// What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31".
  String? value(String id) => form.field(id)?.value;

  /// Put text into a field. False if there is no such field. Sends no event.
  bool setValue(String id, String text) {
    final f = form.field(id);
    if (f != null) form.type(f, f.plain(text), quietly: true);
    return f != null;
  }

  /// What every field holds, by node id.
  Map<String, String> get values => {for (final f in form.fields) f.id: f.value};

  /// Check every field that shows: marks the wrong ones and returns whether all are fine.
  /// The controller of a view has this too, and goes to the first wrong one.
  bool check() => form.checkAll();

  bool setInput(String id, Object value) {
    final v = value is bool ? (value ? 1.0 : 0.0) : (value as num).toDouble();
    return _t._withString(id, (p, n) => _t._setInput(_h, p, n, v)) != 0;
  }

  /// Play a timeline from its start. Returns false for an unknown id.
  bool play(String timeline) => _t._withString(timeline, (p, n) => _t._play(_h, p, n)) != 0;

  /// Stop a timeline and drop what it was doing.
  bool stop(String timeline) => _t._withString(timeline, (p, n) => _t._stop(_h, p, n)) != 0;

  int nodeIndex(String id) => _t._withString(id, (p, n) => _t._nodeIndex(_h, p, n));

  TeqliNode node(int i) {
    final s = _t.stride;
    return TeqliNode((_t._output(_h) + i * s).asTypedList(s).toList());
  }

  String state(int i) {
    final n = _t._nodeState(_h, i); // fills the text buffer; read its address after
    return _t._read(_t._textPtr(_h), n);
  }

  Personality personality(int i) {
    final p = calloc<Float>(5);
    _t._getPersonality(_h, i, p);
    final f = p.asTypedList(5);
    final r = Personality(f[0], f[1], f[2], f[3], f[4]);
    calloc.free(p);
    return r;
  }

  void setPersonality(int i, Personality p) =>
      _t._setPersonality(_h, i, p.energy, p.curiosity, p.shyness, p.playfulness, p.calm);

  bool setPreset(int i, String name) => _t._withString(name, (p, n) => _t._setPreset(_h, i, p, n)) != 0;

  void dispose() {
    if (_h != nullptr) _t._free(_h);
    _h = nullptr;
  }
}
