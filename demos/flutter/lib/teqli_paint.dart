// Draws any .teq v0 document: shapes, text and live transforms. Matches
// shapeSvg in bindings/web/player.js.

import 'package:flutter/widgets.dart';

import 'teqli.dart';
import 'teqli_view.dart' show hexColor;

void paintTeq(Canvas canvas, TeqliScene scene) {
  double n(Object? v, [double or = 0]) => v is num ? v.toDouble() : or;

  final board = scene.board;
  canvas.drawRect(
    Offset.zero & Size(n(board['width']), n(board['height'])),
    Paint()..color = hexColor(board['background'] as String?, const Color(0xFFFFFFFF)),
  );

  final nodes = scene.nodes;
  for (var i = 0; i < nodes.length; i++) {
    final look = nodes[i]['look'] as Map<String, dynamic>;
    final type = nodes[i]['type'];
    final live = scene.node(i);
    final rect = Rect.fromCenter(center: Offset.zero, width: n(look['width']), height: n(look['height']));
    final opacity = n(look['opacity'], 1).clamp(0.0, 1.0);

    canvas.save();
    canvas.translate(live.x, live.y);
    canvas.rotate(live.rotation);
    canvas.scale(live.scaleX, live.scaleY);
    if (opacity < 1) {
      canvas.saveLayer(null, Paint()..color = Color.fromRGBO(0, 0, 0, opacity));
    }

    void shape(Paint paint) {
      if (type == 'ellipse') canvas.drawOval(rect, paint);
      if (type == 'rect') {
        final r = n(look['cornerRadius']).clamp(0.0, rect.shortestSide / 2);
        canvas.drawRRect(RRect.fromRectAndRadius(rect, Radius.circular(r)), paint);
      }
    }

    if (look['fill'] != null) {
      shape(Paint()
        ..isAntiAlias = true
        ..color = hexColor(look['fill'] as String));
    }
    if (look['stroke'] != null && n(look['strokeWidth']) > 0) {
      shape(Paint()
        ..isAntiAlias = true
        ..style = PaintingStyle.stroke
        ..strokeWidth = n(look['strokeWidth'])
        ..color = hexColor(look['stroke'] as String));
    }
    final text = look['text'] as String?;
    if (text != null && text.isNotEmpty) {
      final weight = (n(look['fontWeight'], 400) / 100).round().clamp(1, 9);
      final painter = TextPainter(
        text: TextSpan(
          text: text,
          style: TextStyle(
            fontSize: n(look['fontSize'], 16),
            height: 1.25,
            fontWeight: FontWeight.values[weight - 1],
            color: hexColor(look['textColor'] as String?, const Color(0xFF1D1B29)),
          ),
        ),
        textAlign: TextAlign.center,
        textDirection: TextDirection.ltr,
      )..layout();
      painter.paint(canvas, Offset(-painter.width / 2, -painter.height / 2));
      painter.dispose();
    }
    if (opacity < 1) canvas.restore();
    canvas.restore();
  }
}
