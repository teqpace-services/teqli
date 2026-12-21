// Draws any .teq v0 document. Matches shapeSvg in bindings/web/player.js.

import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/services.dart' show FontLoader;
import 'package:flutter/widgets.dart';

import 'core.dart';
import 'form.dart' show Words;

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

  /// Nodes used as masks. They cut others and aren't drawn themselves.
  late final Set<Object?> masks;

  _Drawing(List<Map<String, dynamic>> nodes) {
    final at = {for (var i = 0; i < nodes.length; i++) nodes[i]['id']: i};
    int? parent(int i) => at[(nodes[i]['rig'] as Map?)?['parent']];
    masks = {for (final n in nodes) if (n['mask'] is String) n['mask']};
    clippers = [
      for (var i = 0; i < nodes.length; i++)
        {
          for (int? j = i, d = 0; j != null && d! <= nodes.length; j = parent(j), d++) ...[
            if (j != i && nodes[j]['clip'] == true) j,
            if (at[nodes[j]['mask']] case final int m when m != i) m,
          ],
        }.toList().reversed.toList(),
    ];
  }

  Path outline(String d, {bool evenOdd = false}) =>
      paths.putIfAbsent('$evenOdd$d', () => _parsePath(d)..fillType = evenOdd ? PathFillType.evenOdd : PathFillType.nonZero);
}

final _drawings = Expando<_Drawing>();

/// Indexes of what cuts each node: frames it's in, and masks.
List<List<int>> clippersOf(TeqliScene scene) => _drawingOf(scene).clippers;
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
  void one(int i, bool behind) {
    final v = live[i];
    if (v.opacity <= 0 || nodes[i]['type'] == 'group' || drawing.masks.contains(nodes[i]['id'])) return;
    final look = nodes[i]['look'] as Map<String, dynamic>;
    final blend = _blends[look['blend']];
    final letters = [for (final j in drawing.clippers[i]) if (nodes[j]['type'] == 'text') j];
    canvas.save();
    for (final j in drawing.clippers[i]) {
      if (!letters.contains(j)) canvas.clipPath(_shape(nodes[j], drawing).transform(matrixOf(live[j])));
    }
    // Frosted glass: what is behind, blurred, inside its shape. Once: glass behind glass is drawn plain.
    final soft = behind ? 0.0 : _n(look['backBlur']).clamp(0.0, 100.0);
    if (soft > 0) {
      canvas.save();
      canvas.clipPath(_shape(nodes[i], drawing).transform(matrixOf(v)));
      canvas.saveLayer(null, Paint()
        ..color = Color.fromRGBO(0, 0, 0, v.opacity)
        ..imageFilter = ui.ImageFilter.blur(sigmaX: soft, sigmaY: soft, tileMode: TileMode.clamp));
      canvas.drawRect(Offset.zero & Size(_n(board['width']), _n(board['height'])), Paint()..color = hexColor(board['background'] as String?, const Color(0x00000000)));
      for (var j = 0; j < i; j++) {
        one(j, true);
      }
      canvas.restore();
      canvas.restore();
    }
    final layer = v.opacity < 1 || blend != null || letters.isNotEmpty;
    if (layer) {
      canvas.saveLayer(null, Paint()
        ..color = Color.fromRGBO(0, 0, 0, v.opacity)
        ..blendMode = blend ?? BlendMode.srcOver);
    }
    canvas.save();
    canvas.transform(matrixOf(v));
    _withEffects(canvas, look, () => _paintNode(canvas, nodes[i], v, drawing, scene.form.words(i)));
    canvas.restore();
    // Letters have no outline to clip to, so what is outside them is taken away instead.
    for (final j in letters) {
      canvas.saveLayer(null, Paint()..blendMode = BlendMode.dstIn);
      canvas.transform(matrixOf(live[j]));
      final l = nodes[j]['look'] as Map<String, dynamic>;
      _paintText(canvas, l, _box(l), const Color(0xFF000000), drawing);
      canvas.restore();
    }
    if (layer) canvas.restore();
    canvas.restore();
  }

  for (var i = 0; i < nodes.length; i++) {
    one(i, false);
  }
}

const _blends = {
  'multiply': BlendMode.multiply, 'screen': BlendMode.screen, 'overlay': BlendMode.overlay, //
  'darken': BlendMode.darken, 'lighten': BlendMode.lighten, 'color-dodge': BlendMode.colorDodge,
  'color-burn': BlendMode.colorBurn, 'hard-light': BlendMode.hardLight, 'soft-light': BlendMode.softLight,
  'difference': BlendMode.difference, 'exclusion': BlendMode.exclusion, 'hue': BlendMode.hue,
  'saturation': BlendMode.saturation, 'color': BlendMode.color, 'luminosity': BlendMode.luminosity,
};

/// Draw with the node's shadow, blur and colour adjustments.
void _withEffects(Canvas canvas, Map<String, dynamic> look, VoidCallback draw) {
  final blur = _n(look['blur']).clamp(0.0, 200.0);
  final shadow = look['shadow'];
  final matrix = adjustMatrix(look['adjust']);
  void body() {
    if (blur == 0 && matrix == null) return draw();
    canvas.saveLayer(null, Paint()
      ..imageFilter = blur > 0 ? ui.ImageFilter.blur(sigmaX: blur, sigmaY: blur, tileMode: TileMode.decal) : null
      ..colorFilter = matrix == null ? null : ColorFilter.matrix(matrix));
    draw();
    canvas.restore();
  }

  if (shadow is Map) {
    final s = _n(shadow['blur']).clamp(0.0, 200.0);
    canvas.saveLayer(null, Paint()
      ..imageFilter = s > 0 ? ui.ImageFilter.blur(sigmaX: s, sigmaY: s, tileMode: TileMode.decal) : null
      ..colorFilter = ColorFilter.mode(hexColor(shadow['color'] as String?, const Color(0x66000000)), BlendMode.srcIn));
    canvas.translate(_n(shadow['x']), _n(shadow['y']));
    body();
    canvas.restore();
  }
  body();
}

/// Picture adjustments as one 4 x 5 colour matrix (offsets out of 255), or null when there are none.
/// Works them out the way `adjustMatrix` in bindings/web/player.js does.
List<double>? adjustMatrix(Object? a) {
  if (a is! Map) return null;
  double v(String key, [double far = 1]) => _n(a[key]).clamp(-far, far);
  var m = <double>[1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
  final none = [...m];
  void then(List<double> n) {
    m = [
      for (var r = 0; r < 4; r++)
        for (var c = 0; c < 5; c++)
          [for (var i = 0; i < 4; i++) n[r * 5 + i] * m[i * 5 + c]].fold(c == 4 ? n[r * 5 + 4] : 0.0, (a, b) => a + b),
    ];
  }

  void gain(double r, double g, double b, [double o = 0]) => then([r, 0, 0, 0, o, 0, g, 0, 0, o, 0, 0, b, 0, o, 0, 0, 0, 1, 0]);
  void spin(double c, double s, double k) => then([
        0.213 + c * 0.787 * k - s * 0.213, 0.715 - c * 0.715 * k - s * 0.715, 0.072 - c * 0.072 * k + s * 0.928, 0, 0, //
        0.213 - c * 0.213 * k + s * 0.143, 0.715 + c * 0.285 * k + s * 0.14, 0.072 - c * 0.072 * k - s * 0.283, 0, 0,
        0.213 - c * 0.213 * k - s * 0.787, 0.715 - c * 0.715 * k + s * 0.715, 0.072 + c * 0.928 * k + s * 0.072, 0, 0,
        0, 0, 0, 1, 0,
      ]);
  if (v('exposure') != 0) {
    final k = math.pow(2, v('exposure')).toDouble();
    gain(k, k, k);
  }
  if (v('brightness') != 0) gain(1, 1, 1, v('brightness') * 0.5);
  if (v('contrast') != 0) {
    final c = v('contrast'), k = c < 0 ? 1 + c : 1 + c * 2;
    gain(k, k, k, (1 - k) / 2);
  }
  if (v('warmth') != 0) gain(1 + v('warmth') * 0.2, 1, 1 - v('warmth') * 0.2);
  if (v('saturation') != 0) spin(1, 0, 1 + v('saturation'));
  if (v('hue', 180) != 0) {
    final t = v('hue', 180) * math.pi / 180;
    spin(math.cos(t), math.sin(t), 1);
  }
  final two = a['duotone'];
  if (two is List && two.length == 2) {
    final d = hexColor('${two[0]}'), l = hexColor('${two[1]}', const Color(0xFFFFFFFF));
    List<double> row(double dark, double light) => [0.213 * (light - dark), 0.715 * (light - dark), 0.072 * (light - dark), 0, dark];
    then([...row(d.r, l.r), ...row(d.g, l.g), ...row(d.b, l.b), 0, 0, 0, 1, 0]);
  }
  if ([for (var i = 0; i < 20; i++) (m[i] - none[i]).abs()].every((x) => x < 1e-6)) return null;
  return [for (var i = 0; i < 20; i++) i % 5 == 4 ? m[i] * 255 : m[i]];
}

Float64List matrixOf(TeqliNode v) {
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

/// The outline cut into the look's dashes.
Path _dashed(Path path, Map<String, dynamic> look) {
  final raw = look['dash'];
  if (raw is! List || raw.isEmpty) return path;
  final dash = [for (final d in raw.take(8)) math.max(0.0, _n(d))];
  if (dash.reduce((a, b) => a + b) < 0.5) return path;
  final out = Path();
  for (final m in path.computeMetrics()) {
    var at = 0.0;
    for (var i = 0; at < m.length; i++) {
      final size = dash[i % dash.length];
      // A dash of no length still draws its round or square ends.
      if (i.isEven) out.addPath(m.extractPath(at, at + math.max(size, 0.01)), Offset.zero);
      at += size;
    }
  }
  return out;
}

void _paintNode(Canvas canvas, Map<String, dynamic> node, TeqliNode v, _Drawing drawing, Words? words) {
  final look = node['look'] as Map<String, dynamic>;
  final type = node['type'];
  final rect = _box(look);

  void pen(Path path) {
    final width = _n(look['strokeWidth']);
    if (width <= 0 || v.stroke.a == 0) return;
    canvas.drawPath(
      _dashed(path, look),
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
  if (words == null) return _paintText(canvas, look, rect, v.textColor, drawing, written: v.write);
  final color = hexColor(words.color, v.textColor);
  if (!words.typed) {
    final lines = words.text == look['text'] ? look['lines'] : null;
    return _paintText(canvas, {...look, 'text': words.text, 'lines': lines}, rect, color, drawing, written: v.write);
  }
  // What is typed may not fit its box: it's cut off there, as a field would.
  canvas.save();
  canvas.clipRect(rect);
  if (words.long) {
    final text = TextPainter(
      text: TextSpan(text: words.text, style: textStyleOf(look, color: color)),
      textDirection: directionOf(words.text),
      textAlign: switch (look['align']) { 'left' => TextAlign.left, 'right' => TextAlign.right, _ => TextAlign.center },
    )..layout(minWidth: rect.width, maxWidth: rect.width);
    text.paint(canvas, rect.topLeft);
    text.dispose();
  } else {
    _paintText(canvas, {...look, 'text': words.text, 'lines': [words.text]}, rect, color, drawing);
  }
  canvas.restore();
}

/// The letters of a node, for a text field or a long text.
TextStyle textStyleOf(Map look, {double scale = 1, required Color color}) => TextStyle(
      inherit: false,
      fontFamily: look['font'] is String ? look['font'] as String : null,
      fontSize: math.max(1.0, _n(look['fontSize'], 16)) * scale,
      height: math.max(0.1, _n(look['lineHeight'], 1.25)),
      leadingDistribution: TextLeadingDistribution.even,
      fontWeight: FontWeight.values[(_n(look['fontWeight'], 400) / 100).round().clamp(1, 9) - 1],
      letterSpacing: _n(look['letterSpacing']) * scale,
      textBaseline: TextBaseline.alphabetic,
      color: color,
    );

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

/// The line bent text sits on. Matches `curvePath` in bindings/web/player.js.
Path? _curve(Map<String, dynamic> look, double size) {
  final deg = _n(look['curve']).clamp(-360.0, 360.0);
  if (deg == 0) return null;
  final w = math.max(1.0, _n(look['width'])), turn = deg.abs() * math.pi / 180, r = w / turn, up = deg > 0 ? 1 : -1;
  final bend = r * (1 - math.cos(math.min(turn, math.pi * 2) / 2));
  final cy = size * 0.35 - up * bend / 2 + up * r;
  final half = math.min(math.pi - 0.0001, turn / 2 + size * 2 / r);
  return Path()..addArc(Rect.fromCircle(center: Offset(0, cy), radius: r), -up * math.pi / 2 - up * half, up * half * 2);
}

final _letter = RegExp(r'\p{L}', unicode: true);
final _rtl = RegExp('[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]');

/// Right to left when the first letter is.
TextDirection directionOf(String text) =>
    _rtl.hasMatch(_letter.firstMatch(text)?[0] ?? '') ? TextDirection.rtl : TextDirection.ltr;

void _paintText(Canvas canvas, Map<String, dynamic> look, Rect rect, Color color, _Drawing drawing, {double written = 1}) {
  final text = look['text'];
  if (text is! String || text.isEmpty || color.a == 0) return;
  final broken = look['lines'];
  final lines = broken is List && broken.isNotEmpty ? [for (final l in broken) '$l'] : text.split('\n');
  final size = math.max(1.0, _n(look['fontSize'], 16));
  final gap = size * _n(look['lineHeight'], 1.25);
  final weight = (_n(look['fontWeight'], 400) / 100).round().clamp(1, 9);
  final edge = look['textStroke'] is String ? _n(look['textStrokeWidth'], 1) : 0.0;
  final passes = [
    if (edge > 0)
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = edge * 2
        ..strokeJoin = StrokeJoin.round
        ..color = hexColor(look['textStroke'] as String?),
    Paint()..color = color,
  ];

  TextPainter layout(String text, Paint paint) => TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            fontFamily: look['font'] as String?,
            fontSize: size,
            fontWeight: FontWeight.values[weight - 1],
            letterSpacing: _n(look['letterSpacing']),
            foreground: paint,
          ),
        ),
        textDirection: directionOf(text),
      )..layout();

  final along = look['textPath'];
  final path = along is String && along.isNotEmpty ? drawing.outline(along) : _curve(look, size);
  if (path != null) {
    final metrics = path.computeMetrics().toList();
    if (metrics.isEmpty) return;
    final m = metrics.first, all = lines.join(' ');
    final cut = written < 1 ? writtenCuts([all], written, look['writeBy'] as String?)[0] : all.length;
    for (final paint in passes) {
      final whole = layout(all, paint), base = whole.computeDistanceToActualBaseline(TextBaseline.alphabetic);
      final start = switch (along is String ? look['align'] : null) {
        'left' => 0.0,
        'right' => m.length - whole.width,
        _ => (m.length - whole.width) / 2,
      };
      // Each letter is placed by where it falls in the whole line, so kerning and direction are kept.
      var at = 0;
      for (final g in all.characters) {
        final boxes = whole.getBoxesForSelection(TextSelection(baseOffset: at, extentOffset: at += g.length));
        if (boxes.isEmpty || g == ' ' || at > cut) continue;
        final mid = (boxes.first.left + boxes.first.right) / 2, where = m.getTangentForOffset(start + mid);
        if (where == null || start + mid < 0 || start + mid > m.length) continue;
        final one = layout(g, paint);
        canvas.save();
        canvas.translate(where.position.dx, where.position.dy);
        canvas.rotate(-where.angle);
        one.paint(canvas, Offset(-one.width / 2, -base));
        canvas.restore();
        one.dispose();
      }
      whole.dispose();
    }
    return;
  }
  // Words still to be written are left out where they will be, so the lines never move.
  final cuts = written < 1 ? writtenCuts(lines, written, look['writeBy'] as String?) : null;
  for (final paint in passes) {
    for (var i = 0; i < lines.length; i++) {
      final cut = cuts?[i] ?? lines[i].length;
      if (cut <= 0) continue;
      final painter = layout(lines[i], paint);
      final x = switch (look['align']) {
        'left' => rect.left,
        'right' => rect.right - painter.width,
        _ => -painter.width / 2,
      };
      final baseline = (i - (lines.length - 1) / 2) * gap + size * 0.35;
      final at = Offset(x, baseline - painter.computeDistanceToActualBaseline(TextBaseline.alphabetic));
      if (cut >= lines[i].length) {
        painter.paint(canvas, at);
      } else {
        // Between where the line starts and where the cut falls: left to right or right to left alike.
        final a = painter.getOffsetForCaret(const TextPosition(offset: 0), Rect.zero).dx;
        final b = painter.getOffsetForCaret(TextPosition(offset: cut), Rect.zero).dx;
        canvas.save();
        canvas.clipRect(Rect.fromLTRB(x + math.min(a, b) - (a <= b ? size : 0), at.dy - size, x + math.max(a, b) + (a <= b ? 0 : size), at.dy + gap + size));
        painter.paint(canvas, at);
        canvas.restore();
      }
      painter.dispose();
    }
  }
}

/// Where each line is cut when [w] (0 to 1) of the words show: a letter at a time, or with [by] 'words' a word
/// at a time. Spaces come free. Matches `writtenCuts` in bindings/web/player.js.
List<int> writtenCuts(List<String> lines, double w, String? by) {
  final words = RegExp(r'\S+'), space = RegExp(r'\s');
  final units = by == 'words'
      ? lines.fold<int>(0, (all, l) => all + words.allMatches(l).length)
      : lines.fold<int>(0, (all, l) => all + l.runes.where((r) => !space.hasMatch(String.fromCharCode(r))).length);
  var left = by == 'words' ? (w * units + 1e-6).floor() : (w * units).round();
  return [
    for (final l in lines)
      () {
        var cut = 0;
        if (by == 'words') {
          for (final m in words.allMatches(l)) {
            if (left <= 0) break;
            left--;
            cut = m.end;
          }
        } else {
          for (final r in l.runes) {
            final ch = String.fromCharCode(r);
            if (!space.hasMatch(ch)) {
              if (left <= 0) break;
              left--;
            }
            cut += ch.length;
          }
        }
        return cut;
      }(),
  ];
}
