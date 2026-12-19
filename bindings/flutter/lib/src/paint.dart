// Draws any .teq v0 document. Matches shapeSvg in bindings/web/player.js.

import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/services.dart' show FontLoader;
import 'package:flutter/widgets.dart';

import 'core.dart';

/// `#RRGGBB` or `#RRGGBBAA`.
Color hexColor(String? hex, [Color fallback = const Color(0xFF000000)]) {
  if (hex == null || !RegExp(r'^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$').hasMatch(hex)) return fallback;
  final v = int.parse(hex.substring(1), radix: 16);
  return hex.length == 7 ? Color(0xFF000000 | v) : Color(((v & 0xFF) << 24) | (v >> 8));
}

double _n(Object? v, [double or = 0]) => v is num && v.isFinite ? v.toDouble() : or;

/// What a scene needs besides its numbers: decoded images, parsed outlines.
class _Drawing {
  final images = <String, ui.Image>{};
  final paths = <String, Path>{};
  late final List<List<int>> clippers;

  _Drawing(List<Map<String, dynamic>> nodes) {
    final at = {for (var i = 0; i < nodes.length; i++) nodes[i]['id']: i};
    int? parent(int i) => at[(nodes[i]['rig'] as Map?)?['parent']];
    clippers = [
      for (var i = 0; i < nodes.length; i++)
        [
          for (int? j = parent(i), d = 0; j != null && d! <= nodes.length; j = parent(j), d++)
            if (nodes[j]['clip'] == true) j,
        ].reversed.toList(),
    ];
  }

  Path outline(String d, {bool evenOdd = false}) =>
      paths.putIfAbsent('$evenOdd$d', () => _parsePath(d)..fillType = evenOdd ? PathFillType.evenOdd : PathFillType.nonZero);
}

final _drawings = Expando<_Drawing>();
_Drawing _drawingOf(TeqliScene scene) => _drawings[scene] ??= _Drawing(scene.nodes);

/// Decode a document's images and load its fonts. One that can't be read is skipped.
Future<void> prepareDrawing(TeqliScene scene) async {
  final drawing = _drawingOf(scene);
  final assets = (scene.doc['assets'] as Map?) ?? const {};
  final fonts = (scene.doc['fonts'] as List?) ?? const [];
  await Future.wait([
    for (final e in assets.entries)
      _quietly(() async {
        final codec = await ui.instantiateImageCodec(base64Decode((e.value as Map)['data'] as String));
        drawing.images[e.key as String] = (await codec.getNextFrame()).image;
      }),
    for (final f in fonts)
      _quietly(() async {
        final data = base64Decode((f as Map)['data'] as String);
        final loader = FontLoader(f['family'] as String)..addFont(Future.value(ByteData.sublistView(data)));
        await loader.load();
      }),
  ]);
}

Future<void> _quietly(Future<void> Function() job) async {
  try {
    await job();
  } catch (e) {
    debugPrint('teqli: skipped an image or font: $e');
  }
}

/// Absolute M, L, C and Z. Anything else ends the outline there.
Path _parsePath(String d) {
  final path = Path();
  final parts = RegExp(r'[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?').allMatches(d).map((m) => m[0]!).toList();
  var i = 0, command = '';
  double next() => double.parse(parts[i++]);
  bool numbers(int n) => i + n <= parts.length && parts.sublist(i, i + n).every((p) => double.tryParse(p) != null);
  while (i < parts.length) {
    if (RegExp(r'^[A-Za-z]$').hasMatch(parts[i])) command = parts[i++];
    switch (command) {
      case 'M' when numbers(2):
        path.moveTo(next(), next());
        command = 'L';
      case 'L' when numbers(2):
        path.lineTo(next(), next());
      case 'C' when numbers(6):
        path.cubicTo(next(), next(), next(), next(), next(), next());
      case 'Z':
        path.close();
        command = '';
      default:
        return path;
    }
  }
  return path;
}

/// Draw the scene as it is now, with the document's own shapes, images and text.
void paintTeq(Canvas canvas, TeqliScene scene) {
  final drawing = _drawingOf(scene);
  final nodes = scene.nodes;
  final board = scene.board;
  canvas.drawRect(
    Offset.zero & Size(_n(board['width']), _n(board['height'])),
    Paint()..color = hexColor(board['background'] as String?, const Color(0x00000000)),
  );

  final live = [for (var i = 0; i < nodes.length; i++) scene.node(i)];
  for (var i = 0; i < nodes.length; i++) {
    final v = live[i];
    if (v.opacity <= 0 || nodes[i]['type'] == 'group') continue;
    canvas.save();
    for (final j in drawing.clippers[i]) {
      canvas.clipPath(_shape(nodes[j], drawing).transform(_matrix(live[j])));
    }
    canvas.transform(_matrix(v));
    final faded = v.opacity < 1;
    if (faded) canvas.saveLayer(null, Paint()..color = Color.fromRGBO(0, 0, 0, v.opacity));
    _paintNode(canvas, nodes[i], v, drawing);
    if (faded) canvas.restore();
    canvas.restore();
  }
}

Float64List _matrix(TeqliNode v) {
  final c = math.cos(v.rotation), s = math.sin(v.rotation);
  return Float64List.fromList([
    c * v.scaleX, s * v.scaleX, 0, 0, //
    -s * v.scaleY, c * v.scaleY, 0, 0,
    0, 0, 1, 0,
    v.x, v.y, 0, 1,
  ]);
}

Rect _box(Map<String, dynamic> look) =>
    Rect.fromCenter(center: Offset.zero, width: math.max(0, _n(look['width'])), height: math.max(0, _n(look['height'])));

Path _shape(Map<String, dynamic> node, _Drawing drawing) {
  final look = node['look'] as Map<String, dynamic>;
  final rect = _box(look);
  switch (node['type']) {
    case 'ellipse':
      return Path()..addOval(rect);
    case 'path':
      return drawing.outline('${look['path'] ?? ''}', evenOdd: look['evenOdd'] == true);
    default:
      final r = _n(look['cornerRadius']).clamp(0.0, rect.shortestSide / 2);
      return Path()..addRRect(RRect.fromRectAndRadius(rect, Radius.circular(r)));
  }
}

Shader? _gradient(Map<String, dynamic> look) {
  final g = look['gradient'];
  if (g is! Map || g['stops'] is! List) return null;
  final stops = [
    for (final s in (g['stops'] as List).whereType<Map>())
      (_n(s['at']).clamp(0.0, 1.0), hexColor(s['color'] as String?, const Color(0x00000000))),
  ]..sort((a, b) => a.$1.compareTo(b.$1));
  if (stops.length < 2) return null;
  final colors = [for (final s in stops) s.$2], at = [for (final s in stops) s.$1];
  final w = _n(look['width']), h = _n(look['height']), a = _n(g['angle']) * math.pi / 180;
  switch (g['type']) {
    case 'radial':
      final m = Matrix4.diagonal3Values(w == 0 ? 1 : w / 2, h == 0 ? 1 : h / 2, 1).storage;
      return ui.Gradient.radial(Offset.zero, 1, colors, at, TileMode.clamp, m);
    case 'angular':
      return ui.Gradient.sweep(Offset.zero, colors, at, TileMode.clamp, 0, math.pi * 2, Matrix4.rotationZ(a).storage);
    default:
      final r = ((w * math.cos(a)).abs() + (h * math.sin(a)).abs()) / 2;
      final p = Offset(math.cos(a) * r, math.sin(a) * r);
      return ui.Gradient.linear(-p, p, colors, at);
  }
}

void _paintNode(Canvas canvas, Map<String, dynamic> node, TeqliNode v, _Drawing drawing) {
  final look = node['look'] as Map<String, dynamic>;
  final type = node['type'];
  final rect = _box(look);

  void pen(Path path) {
    final width = _n(look['strokeWidth']);
    if (width <= 0 || v.stroke.a == 0) return;
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..strokeCap = switch (look['cap']) { 'round' => StrokeCap.round, 'square' => StrokeCap.square, _ => StrokeCap.butt }
        ..strokeJoin = switch (look['join']) { 'round' => StrokeJoin.round, 'bevel' => StrokeJoin.bevel, _ => StrokeJoin.miter }
        ..color = v.stroke,
    );
  }

  switch (type) {
    case 'rect' || 'ellipse' || 'path' || 'frame':
      final path = _shape(node, drawing);
      final shader = _gradient(look);
      if (shader != null) {
        canvas.drawPath(path, Paint()..shader = shader);
      } else if (v.fill.a > 0) {
        canvas.drawPath(path, Paint()..color = v.fill);
      }
      pen(path);
    case 'image':
      final path = _shape(node, drawing);
      final image = drawing.images[look['image']];
      if (image == null) {
        canvas.drawPath(path, Paint()..color = const Color(0xFFDFE4EA));
      } else {
        canvas.save();
        canvas.clipPath(path);
        canvas.scale(look['flipX'] == true ? -1 : 1, look['flipY'] == true ? -1 : 1);
        canvas.drawImageRect(
          image,
          Rect.fromLTWH(0, 0, image.width.toDouble(), image.height.toDouble()),
          _imageBox(look, rect, image.width.toDouble(), image.height.toDouble()),
          Paint()..filterQuality = FilterQuality.medium,
        );
        canvas.restore();
      }
      pen(path);
    case 'teqon':
      _paintIcon(canvas, look['icon'], rect, v, drawing);
  }
  _paintText(canvas, look, rect, v.textColor);
}

/// Where the whole picture goes, before its shape cuts it. `focus` says which part a crop keeps.
Rect _imageBox(Map<String, dynamic> look, Rect box, double w, double h) {
  if (look['fit'] == 'fill') return box;
  final cover = look['fit'] != 'contain';
  final s = cover
      ? math.max(box.width / w, box.height / h) * math.max(1, _n(look['imageZoom'], 1))
      : math.min(box.width / w, box.height / h);
  final focus = look['focus'];
  final at = cover && focus is List && focus.length == 2 ? focus : const [0.5, 0.5];
  final size = Size(w * s, h * s);
  return Offset(
        box.left + (box.width - size.width) * _n(at[0], 0.5).clamp(0.0, 1.0),
        box.top + (box.height - size.height) * _n(at[1], 0.5).clamp(0.0, 1.0),
      ) &
      size;
}

void _paintIcon(Canvas canvas, Object? icon, Rect rect, TeqliNode v, _Drawing drawing) {
  if (icon is! Map || icon['box'] is! List || icon['layers'] is! List) return;
  final box = [for (final b in icon['box'] as List) _n(b)];
  if (box.length != 4 || box[2] <= 0 || box[3] <= 0) return;
  Color role(Object? c) => switch (c) {
        'primary' => v.fill,
        'secondary' => v.stroke,
        String s => hexColor(s, const Color(0x00000000)),
        _ => const Color(0x00000000),
      };
  canvas.save();
  canvas.scale(rect.width / box[2], rect.height / box[3]);
  canvas.translate(-(box[0] + box[2] / 2), -(box[1] + box[3] / 2));
  for (final l in (icon['layers'] as List).whereType<Map>()) {
    final path = drawing.outline('${l['path'] ?? ''}', evenOdd: l['evenOdd'] == true);
    final opacity = _n(l['opacity'], 1).clamp(0.0, 1.0);
    final fill = role(l['fill']), stroke = role(l['stroke']);
    final cuts = l['cut'] is List ? (l['cut'] as List).whereType<Map>().toList() : const <Map>[];
    final sharp = l['sharp'] == true;
    final layer = opacity < 1 || cuts.isNotEmpty;
    // Fill and stroke fade together, so where they overlap doesn't show.
    if (layer) canvas.saveLayer(null, Paint()..color = Color.fromRGBO(0, 0, 0, opacity));
    if (fill.a > 0) canvas.drawPath(path, Paint()..color = fill);
    if (stroke.a > 0 && _n(l['strokeWidth']) > 0) {
      canvas.drawPath(
        path,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = _n(l['strokeWidth'])
          ..strokeCap = sharp ? StrokeCap.square : StrokeCap.round
          ..strokeJoin = sharp ? StrokeJoin.miter : StrokeJoin.round
          ..color = stroke,
      );
    }
    for (final c in cuts) {
      final hole = drawing.outline('${c['path'] ?? ''}');
      final erase = Paint()..blendMode = BlendMode.dstOut;
      if (c['fill'] != false) canvas.drawPath(hole, erase);
      if (_n(c['width']) > 0) {
        canvas.drawPath(
          hole,
          Paint()
            ..blendMode = BlendMode.dstOut
            ..style = PaintingStyle.stroke
            ..strokeWidth = _n(c['width'])
            ..strokeCap = StrokeCap.round
            ..strokeJoin = StrokeJoin.round,
        );
      }
    }
    if (layer) canvas.restore();
  }
  canvas.restore();
}

void _paintText(Canvas canvas, Map<String, dynamic> look, Rect rect, Color color) {
  final text = look['text'];
  if (text is! String || text.isEmpty || color.a == 0) return;
  final broken = look['lines'];
  final lines = broken is List && broken.isNotEmpty ? [for (final l in broken) '$l'] : text.split('\n');
  final size = math.max(1.0, _n(look['fontSize'], 16));
  final gap = size * _n(look['lineHeight'], 1.25);
  final weight = (_n(look['fontWeight'], 400) / 100).round().clamp(1, 9);
  for (var i = 0; i < lines.length; i++) {
    final painter = TextPainter(
      text: TextSpan(
        text: lines[i],
        style: TextStyle(
          fontFamily: look['font'] as String?,
          fontSize: size,
          fontWeight: FontWeight.values[weight - 1],
          color: color,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    final x = switch (look['align']) {
      'left' => rect.left,
      'right' => rect.right - painter.width,
      _ => -painter.width / 2,
    };
    final baseline = (i - (lines.length - 1) / 2) * gap + size * 0.35;
    painter.paint(canvas, Offset(x, baseline - painter.computeDistanceToActualBaseline(TextBaseline.alphabetic)));
    painter.dispose();
  }
}
