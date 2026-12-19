import 'package:flutter/gestures.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/widgets.dart';

import 'core.dart';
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
  Object? _error;
  bool _reduceMotion = false;
  bool _opened = false;
  bool _dark = false;

  bool get _owned => widget.scene == null;
  double get _w => (_scene!.board['width'] as num).toDouble();
  double get _h => (_scene!.board['height'] as num).toDouble();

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
      _applyInputs();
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
      _applyInputs();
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
        if (_owned) _scene?.dispose();
        _use(Teqli.instance.load(text, dark: _dark));
      });
    } catch (e, stack) {
      if (!mounted || asset != widget.asset) return;
      setState(() => _error = e);
      FlutterError.reportError(FlutterErrorDetails(exception: e, stack: stack, library: 'teqli', context: ErrorDescription('opening $asset')));
    }
  }

  void _use(TeqliScene scene) {
    _scene = scene;
    _applyInputs();
    // Images and fonts arrive a moment later; draw again when they do.
    prepareDrawing(scene).then((_) {
      if (mounted) _repaint.value++;
    });
  }

  void _applyInputs() {
    // The app can still take charge of reduceMotion by naming it in its inputs.
    final all = {'reduceMotion': _reduceMotion, ...widget.inputs, ...?widget.controller?._inputs};
    all.forEach(_scene!.setInput);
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
    _repaint.value++;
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

        // Claim drags so a parent list or tab view doesn't scroll away while
        // a finger is playing with the scene; raw pointer events still arrive.
        return GestureDetector(
          onVerticalDragUpdate: (_) {},
          onHorizontalDragUpdate: (_) {},
          child: MouseRegion(
            onHover: (e) => move(e.localPosition),
            onExit: (e) => move(e.localPosition, present: false),
            child: Listener(
              onPointerDown: (e) {
                final p = _toBoard(e.localPosition, size);
                scene.pointerDown(p.dx, p.dy).forEach(_send);
                _wake();
              },
              onPointerMove: (e) => move(e.localPosition),
              onPointerUp: (e) => move(e.localPosition, present: e.kind == PointerDeviceKind.mouse),
              onPointerCancel: (e) => move(e.localPosition, present: false),
              child: CustomPaint(
                size: size,
                painter: _Painter(scene, widget.paint, _repaint, _w, _h),
              ),
            ),
          ),
        );
      }),
    );
  }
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
