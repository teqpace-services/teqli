import 'package:flutter/gestures.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/widgets.dart';

import 'controls.dart';
import 'core.dart';
import 'feel.dart';
import 'form.dart';
import 'paint.dart';

typedef TeqliPaint = void Function(Canvas canvas, TeqliScene scene);

/// Frame timing, for performance checks.
class TeqliStats extends ChangeNotifier {
  double stepMicros = 0;
  double fps = 0;
  bool asleep = false;
  int frames = 0;

  void _frame(double stepUs, double dt) {
    stepMicros = stepMicros == 0 ? stepUs : stepMicros * 0.95 + stepUs * 0.05;
    if (dt > 0) fps = fps == 0 ? 1 / dt : fps * 0.95 + (1 / dt) * 0.05;
    frames++;
    asleep = false;
    if (frames % 15 == 0) notifyListeners();
  }

  void _sleep() {
    asleep = true;
    fps = 0;
    notifyListeners();
  }
}

/// Talks to a [TeqliView] from outside it.
class TeqliController {
  _TeqliViewState? _state;
  final _inputs = <String, Object>{};

  /// The running scene, or null until the file has loaded.
  TeqliScene? get scene => _state?._scene;

  /// Set an app input. Values set before the file loads are kept for it.
  void setInput(String id, Object value) {
    _inputs[id] = value;
    scene?.setInput(id, value);
    wake();
  }

  /// Play a timeline from its start.
  void play(String timeline) {
    scene?.play(timeline);
    wake();
  }

  /// Stop a timeline and drop what it was doing.
  void stop(String timeline) {
    scene?.stop(timeline);
    wake();
  }

  /// An input's value now, whether the app or the design set it. Booleans are 0 or 1.
  double? input(String id) => scene?.input(id);

  /// What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31".
  String? value(String id) => scene?.value(id);

  /// Put text into a field. False if there is no such field. Sends no event.
  bool setValue(String id, String text) {
    final ok = scene?.setValue(id, text) ?? false;
    wake();
    return ok;
  }

  /// What every field holds, by node id.
  Map<String, String> get values => scene?.values ?? const {};

  /// Check every field that shows: marks the wrong ones, goes to the first, and returns whether all are fine.
  bool check() {
    final ok = scene?.check() ?? true;
    _state?._typing?.settleFocus();
    wake();
    return ok;
  }

  /// Call after changing the [scene] directly.
  void wake() => _state?._wake();
}

/// Shows a design, steps it every frame, and stops when everything has settled.
class TeqliView extends StatefulWidget {
  /// Play a scene you loaded yourself with [Teqli.load]. You dispose it.
  const TeqliView({
    super.key,
    required TeqliScene this.scene,
    this.paint = paintTeq,
    this.onEvent,
    this.controller,
    this.stats,
    this.inputs = const {},
  })  : asset = null,
        dark = null;

  /// Play a `.teq.json` file from the app's assets.
  const TeqliView.asset(
    String this.asset, {
    super.key,
    this.paint = paintTeq,
    this.onEvent,
    this.controller,
    this.stats,
    this.inputs = const {},
    this.dark,
  }) : scene = null;

  final TeqliScene? scene;
  final String? asset;

  /// Use the design's dark colours. Follows the phone when left out.
  final bool? dark;

  /// Draws the scene. By default the document's own shapes and text.
  final TeqliPaint paint;

  /// Events from the design's rules, as "nodeId:event".
  final void Function(String event)? onEvent;
  final TeqliController? controller;
  final TeqliStats? stats;

  /// App inputs (bool or num). Changing them updates the design.
  final Map<String, Object> inputs;

  @override
  State<TeqliView> createState() => _TeqliViewState();
}

class _TeqliViewState extends State<TeqliView> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  Duration _last = Duration.zero;
  final _repaint = ValueNotifier<int>(0);
  final _watch = Stopwatch();
  TeqliScene? _scene;
  Typing? _typing;
  List<Heard> _heard = const [];
  Object? _error;
  bool _reduceMotion = false;
  bool _opened = false;
  bool _dark = false;

  bool get _owned => widget.scene == null;
  double get _w => (_scene!.board['width'] as num).toDouble();
  /// How tall what shows is: less than the board when the screen scrolls.
  double get _h {
    final b = _scene!.board, h = (b['height'] as num).toDouble(), shows = b['scroll'];
    return shows is num && shows > 0 && shows < h ? shows.toDouble() : h;
  }

  @override
  void initState() {
    super.initState();
    widget.controller?._state = this;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _reduceMotion = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final dark = widget.dark ?? (MediaQuery.maybePlatformBrightnessOf(context) == Brightness.dark);
    final turned = dark != _dark && widget.asset != null && _scene?.doc['tokens'] != null;
    _dark = dark;
    if (!_opened || turned) {
      _opened = true;
      _open();
    } else if (_scene != null) {
      _applyInputs(widget.inputs);
    }
  }

  @override
  void didUpdateWidget(TeqliView old) {
    super.didUpdateWidget(old);
    if (old.controller != widget.controller && old.controller?._state == this) old.controller!._state = null;
    widget.controller?._state = this;
    _dark = widget.dark ?? _dark;
    if (old.scene != widget.scene || old.asset != widget.asset || old.dark != widget.dark) {
      if (old.scene == null) _scene?.dispose();
      _scene = null;
      _open();
    } else if (_scene != null && !mapEquals(old.inputs, widget.inputs)) {
      _applyInputs(old.inputs);
    }
  }

  Future<void> _open() async {
    final asset = widget.asset;
    _error = null;
    if (asset == null) {
      _use(widget.scene!);
      return;
    }
    try {
      final text = await DefaultAssetBundle.of(context).loadString(asset);
      if (!mounted || asset != widget.asset) return;
      setState(() {
        final old = _scene, scene = Teqli.instance.load(text, dark: _dark);
        if (old != null) scene.form.take(old.form); // only the colours changed
        _use(scene);
        if (_owned) old?.dispose();
      });
    } catch (e, stack) {
      if (!mounted || asset != widget.asset) return;
      setState(() => _error = e);
      FlutterError.reportError(FlutterErrorDetails(exception: e, stack: stack, library: 'teqli', context: ErrorDescription('opening $asset')));
    }
  }

  void _use(TeqliScene scene) {
    _scene = scene;
    scene.onFeel = feel;
    _typing = Typing(scene, () {
      scene.events().forEach(_send);
      _wake();
    });
    _heard = scene.form.heard();
    _applyInputs();
    // Images and fonts arrive a moment later; draw again when they do.
    prepareDrawing(scene).then((_) {
      if (mounted) _repaint.value++;
    });
  }

  /// With [old], only what is new since then: the design may have changed the others itself.
  void _applyInputs([Map<String, Object>? old]) {
    final own = widget.controller?._inputs ?? const <String, Object>{};
    // The app can still take charge of reduceMotion by naming it in its inputs.
    if (old != null && !own.containsKey('reduceMotion')) _scene!.setInput('reduceMotion', widget.inputs['reduceMotion'] ?? _reduceMotion);
    final all = old == null ? {'reduceMotion': _reduceMotion, ...widget.inputs, ...own} : widget.inputs;
    all.forEach((id, v) {
      if (old == null || old[id] != v) _scene!.setInput(id, v);
    });
    _wake();
  }

  void _wake() {
    if (_scene != null && !_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  void _tick(Duration now) {
    final scene = _scene;
    if (scene == null) return _ticker.stop();
    final dt = _last == Duration.zero ? 1 / 60 : (now - _last).inMicroseconds / 1e6;
    _last = now;
    _watch
      ..reset()
      ..start();
    final awake = scene.step(dt.clamp(0.0, 0.1));
    _watch.stop();
    scene.events().forEach(_send);
    widget.stats?._frame(_watch.elapsedMicroseconds.toDouble(), dt);
    _typing?.settleFocus();
    _repaint.value++;
    final heard = scene.form.heard();
    if (!listEquals(heard, _heard)) setState(() => _heard = heard);
    for (final text in scene.form.news()) {
      // The one that replaces it isn't in every Flutter we support.
      // ignore: deprecated_member_use
      SemanticsService.announce(text, Directionality.maybeOf(context) ?? TextDirection.ltr);
    }
    if (!awake) {
      _ticker.stop();
      widget.stats?._sleep();
    }
  }

  void _send(String event) => widget.onEvent?.call(event);

  Offset _toBoard(Offset local, Size size) => Offset(local.dx / size.width * _w, local.dy / size.height * _h);

  @override
  void dispose() {
    if (widget.controller?._state == this) widget.controller!._state = null;
    _ticker.dispose();
    _repaint.dispose();
    if (_owned) _scene?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scene = _scene;
    if (scene == null) return kDebugMode && _error != null ? ErrorWidget(_error!) : const SizedBox.shrink();
    return AspectRatio(
      aspectRatio: _w / _h,
      child: LayoutBuilder(builder: (context, c) {
        final size = c.biggest;
        void move(Offset local, {bool present = true}) {
          final p = _toBoard(local, size);
          scene.setPointer(p.dx, p.dy, present: present);
          _wake();
        }

        final typing = _typing!, k = size.width / _w;
        void settle(List<String> events) {
          events.forEach(_send);
          typing.settleFocus();
          _wake();
        }

        // Claim drags so a parent list or tab view doesn't scroll away while a finger is playing
        // with the scene; raw pointer events still arrive. With things to drag, only those are claimed.
        bool mine(Offset at) {
          final p = _toBoard(at, size);
          return !scene.form.drags || scene.draggableAt(p.dx, p.dy) >= 0;
        }

        final board = RawGestureDetector(
          gestures: {
            _Across: GestureRecognizerFactoryWithHandlers<_Across>(() => _Across(), (r) => r
              ..mine = mine
              ..onUpdate = (_) {}),
            _Down: GestureRecognizerFactoryWithHandlers<_Down>(() => _Down(), (r) => r
              ..mine = mine
              ..onUpdate = (_) {}),
          },
          child: MouseRegion(
            onHover: (e) => move(e.localPosition),
            onExit: (e) => move(e.localPosition, present: false),
            child: Listener(
              onPointerDown: (e) {
                final p = _toBoard(e.localPosition, size);
                typing.drop();
                settle(scene.pointerDown(p.dx, p.dy));
              },
              onPointerMove: (e) => move(e.localPosition),
              onPointerUp: (e) {
                final p = _toBoard(e.localPosition, size);
                settle(scene.pointerUp(p.dx, p.dy));
                move(e.localPosition, present: e.kind == PointerDeviceKind.mouse);
              },
              onPointerCancel: (e) => move(e.localPosition, present: false),
              child: CustomPaint(
                size: size,
                painter: _Painter(scene, widget.paint, _repaint, _w, _h),
              ),
            ),
          ),
        );
        final fields = scene.form.fields;
        if (fields.isEmpty && scene.form.parts.isEmpty) return board;
        Widget follow(int i, Widget child, {bool fades = false}) =>
            Follow(key: ValueKey((scene, i)), scene: scene, i: i, k: k, frame: _repaint, fades: fades, child: child);
        return AutofillGroup(
          child: Stack(children: [
            board,
            for (final h in _heard)
              follow(
                h.part.i,
                PartBox(h, form: scene.form, press: (p) {
                  final v = scene.node(p.i);
                  settle([...scene.pointerDown(v.x, v.y), ...scene.pointerUp(v.x, v.y)]);
                  scene.setPointer(v.x, v.y, present: false);
                }, slide: (p, by) {
                  scene.form.slide(p, by);
                  settle(scene.events());
                }),
              ),
            for (final f in fields)
              follow(f.i, FieldBox(typing: typing, field: f, k: k, frame: _repaint, last: f == fields.last), fades: true),
          ]),
        );
      }),
    );
  }
}

/// Claims a drag only where [mine] says.
class _Across extends HorizontalDragGestureRecognizer {
  bool Function(Offset at)? mine;
  @override
  bool isPointerAllowed(PointerEvent event) => mine!(event.localPosition) && super.isPointerAllowed(event);
}

class _Down extends VerticalDragGestureRecognizer {
  bool Function(Offset at)? mine;
  @override
  bool isPointerAllowed(PointerEvent event) => mine!(event.localPosition) && super.isPointerAllowed(event);
}

class _Painter extends CustomPainter {
  _Painter(this.scene, this.paintFn, Listenable repaint, this.w, this.h) : super(repaint: repaint);
  final TeqliScene scene;
  final TeqliPaint paintFn;
  final double w, h;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    canvas.clipRect(Offset.zero & size);
    canvas.scale(size.width / w, size.height / h);
    paintFn(canvas, scene);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_Painter old) => old.scene != scene;
}
