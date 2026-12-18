// TeqliView: shows a scene, steps it every frame, and stops the ticker when
// everything has settled (zero work while nothing moves).

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import 'teqli.dart';
import 'teqli_paint.dart';

typedef TeqliPaint = void Function(Canvas canvas, TeqliScene scene);

/// Frame timing, for the Phase 0 performance check.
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

class TeqliController {
  _TeqliViewState? _state;

  /// Call after changing an input or the personality from outside.
  void wake() => _state?._wake();
}

class TeqliView extends StatefulWidget {
  const TeqliView({
    super.key,
    required this.scene,
    this.paint = paintTeq,
    this.onEvent,
    this.controller,
    this.stats,
  });

  final TeqliScene scene;

  /// Draws the scene. By default the document's own shapes and text.
  final TeqliPaint paint;
  final void Function(String event)? onEvent;
  final TeqliController? controller;
  final TeqliStats? stats;

  @override
  State<TeqliView> createState() => _TeqliViewState();
}

class _TeqliViewState extends State<TeqliView> with SingleTickerProviderStateMixin {
  late final Ticker _ticker = createTicker(_tick);
  Duration _last = Duration.zero;
  final _repaint = ValueNotifier<int>(0);
  final _watch = Stopwatch();

  double get _w => (widget.scene.board['width'] as num).toDouble();
  double get _h => (widget.scene.board['height'] as num).toDouble();

  @override
  void initState() {
    super.initState();
    widget.controller?._state = this;
    _wake();
  }

  @override
  void didUpdateWidget(TeqliView old) {
    super.didUpdateWidget(old);
    widget.controller?._state = this;
  }

  void _wake() {
    if (!_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  void _tick(Duration now) {
    final dt = _last == Duration.zero ? 1 / 60 : (now - _last).inMicroseconds / 1e6;
    _last = now;
    _watch
      ..reset()
      ..start();
    final awake = widget.scene.step(dt.clamp(0.0, 0.1));
    _watch.stop();
    for (final ev in widget.scene.events()) {
      widget.onEvent?.call(ev);
    }
    widget.stats?._frame(_watch.elapsedMicroseconds.toDouble(), dt);
    _repaint.value++;
    if (!awake) {
      _ticker.stop();
      widget.stats?._sleep();
    }
  }

  Offset _toBoard(Offset local, Size size) => Offset(local.dx / size.width * _w, local.dy / size.height * _h);

  @override
  void dispose() {
    _ticker.dispose();
    _repaint.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AspectRatio(
      aspectRatio: _w / _h,
      child: LayoutBuilder(builder: (context, c) {
        final size = c.biggest;
        void move(Offset local, {bool present = true}) {
          final p = _toBoard(local, size);
          widget.scene.setPointer(p.dx, p.dy, present: present);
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
              // A finger "arrives" on touch-down: let the scene see it coming first.
              widget.scene.setPointer(p.dx, p.dy);
              for (final ev in widget.scene.pointerDown(p.dx, p.dy)) {
                widget.onEvent?.call(ev);
              }
              _wake();
            },
            onPointerMove: (e) => move(e.localPosition),
            onPointerUp: (e) => move(e.localPosition, present: e.kind == PointerDeviceKind.mouse),
            onPointerCancel: (e) => move(e.localPosition, present: false),
            child: CustomPaint(
              size: size,
              painter: _Painter(widget.scene, widget.paint, _repaint, _w, _h),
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

Color hexColor(String? hex, [Color fallback = const Color(0xFF000000)]) {
  if (hex == null || !hex.startsWith('#')) return fallback;
  final v = int.parse(hex.substring(1), radix: 16);
  return hex.length == 7 ? Color(0xFF000000 | v) : Color(((v & 0xFF) << 24) | (v >> 8));
}
