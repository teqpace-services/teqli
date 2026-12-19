// Teqli test app: the same Rust core as the web demos, running in
// Flutter through dart:ffi. Three demos plus a performance readout.

import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:teqli/teqli.dart';


void main() => runApp(const TeqliDemoApp());

class TeqliDemoApp extends StatelessWidget {
  const TeqliDemoApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Teqli',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorSchemeSeed: const Color(0xFF7C5CFF), useMaterial3: true),
      home: const DefaultTabController(
        length: 3,
        child: Scaffold(
          appBar: _DemoTabs(),
          body: SafeArea(
            top: false,
            child: TabBarView(
              physics: NeverScrollableScrollPhysics(),
              children: [BlobDemo(), ShyDeleteDemo(), FileDemo()],
            ),
          ),
        ),
      ),
    );
  }
}

/// The tab bar, kept clear of the phone's status bar.
class _DemoTabs extends StatelessWidget implements PreferredSizeWidget {
  const _DemoTabs();

  @override
  Size get preferredSize => const Size.fromHeight(kTextTabBarHeight);

  @override
  Widget build(BuildContext context) => const SafeArea(
        bottom: false,
        child: TabBar(tabs: [Tab(text: 'Curious blob'), Tab(text: 'Shy Delete'), Tab(text: 'Examples')]),
      );
}

/// Loads a scene from the app's assets (once).
class SceneLoader extends StatefulWidget {
  const SceneLoader({super.key, required this.asset, required this.builder});
  final String asset;
  final Widget Function(TeqliScene scene) builder;

  @override
  State<SceneLoader> createState() => _SceneLoaderState();
}

class _SceneLoaderState extends State<SceneLoader> {
  late final Future<TeqliScene> _scene = rootBundle.loadString(widget.asset).then(Teqli.instance.load);

  @override
  void dispose() {
    _scene.then((s) => s.dispose(), onError: (_) {});
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<TeqliScene>(
      future: _scene,
      builder: (context, snap) {
        if (snap.hasError) return Center(child: Text('${snap.error}'));
        if (!snap.hasData) return const Center(child: CircularProgressIndicator());
        return widget.builder(snap.data!);
      },
    );
  }
}

class StatsLine extends StatelessWidget {
  const StatsLine({super.key, required this.stats, this.extra});
  final TeqliStats stats;
  final String Function()? extra;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: stats,
      builder: (context, _) => Text(
        stats.asleep
            ? 'asleep: no frames, 0% CPU · core ${stats.stepMicros.toStringAsFixed(0)} µs/frame${extra != null ? ' · ${extra!()}' : ''}'
            : '${stats.fps.toStringAsFixed(0)} fps · core ${stats.stepMicros.toStringAsFixed(0)} µs/frame${extra != null ? ' · ${extra!()}' : ''}',
        style: const TextStyle(fontFamily: 'monospace', fontSize: 12, color: Color(0xFF6B6880)),
      ),
    );
  }
}

// ---------------------------------------------------------------------------
// Curious blob

const _presets = ['shy', 'curious', 'playful', 'stubborn', 'sleepy', 'proud', 'nervous'];

class BlobDemo extends StatelessWidget {
  const BlobDemo({super.key});

  @override
  Widget build(BuildContext context) =>
      SceneLoader(asset: 'assets/curious-blob.teq.json', builder: (s) => _BlobPage(scene: s));
}

class _BlobPage extends StatefulWidget {
  const _BlobPage({required this.scene});
  final TeqliScene scene;

  @override
  State<_BlobPage> createState() => _BlobPageState();
}

class _BlobPageState extends State<_BlobPage> {
  final controller = TeqliController();
  final stats = TeqliStats();
  String? preset = 'curious';
  late final int blob = widget.scene.nodeIndex('n_blob');

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    widget.scene.setInput('reduceMotion', MediaQuery.disableAnimationsOf(context));
    controller.wake();
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.scene.personality(blob);
    final sliders = {
      'Energy': p.energy,
      'Curiosity': p.curiosity,
      'Shyness': p.shyness,
      'Playfulness': p.playfulness,
      'Calm': p.calm,
    };
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: TeqliView(scene: widget.scene, paint: paintBlob, controller: controller, stats: stats),
        ),
        const SizedBox(height: 8),
        StatsLine(stats: stats, extra: () => 'interest ${widget.scene.node(blob).interest.toStringAsFixed(2)}'),
        const SizedBox(height: 12),
        Wrap(spacing: 6, runSpacing: 6, children: [
          for (final name in _presets)
            ChoiceChip(
              label: Text(name[0].toUpperCase() + name.substring(1)),
              selected: preset == name,
              onSelected: (_) => setState(() {
                widget.scene.setPreset(blob, name);
                preset = name;
                controller.wake();
              }),
            ),
        ]),
        for (final e in sliders.entries)
          Row(children: [
            SizedBox(width: 92, child: Text(e.key)),
            Expanded(
              child: Slider(
                value: e.value,
                onChanged: (v) => setState(() {
                  final q = widget.scene.personality(blob);
                  widget.scene.setPersonality(
                    blob,
                    Personality(
                      e.key == 'Energy' ? v : q.energy,
                      e.key == 'Curiosity' ? v : q.curiosity,
                      e.key == 'Shyness' ? v : q.shyness,
                      e.key == 'Playfulness' ? v : q.playfulness,
                      e.key == 'Calm' ? v : q.calm,
                    ),
                  );
                  preset = null;
                  controller.wake();
                }),
              ),
            ),
            SizedBox(width: 36, child: Text(e.value.toStringAsFixed(2), textAlign: TextAlign.right)),
          ]),
      ],
    );
  }
}

void paintBlob(Canvas canvas, TeqliScene scene) {
  final board = scene.board;
  final w = (board['width'] as num).toDouble(), h = (board['height'] as num).toDouble();
  canvas.drawRect(Rect.fromLTWH(0, 0, w, h), Paint()..color = hexColor(board['background'] as String?));
  final def = scene.nodes.first;
  final look = def['look'] as Map<String, dynamic>;
  final rx = (look['width'] as num) / 2, ry = (look['height'] as num) / 2;
  final n = scene.node(0);

  canvas.drawOval(
    Rect.fromCenter(center: Offset(n.x, math.min(h - 12, n.y + ry * n.scaleY + 22)), width: rx * 1.6 * n.scaleX, height: 20),
    Paint()..color = const Color(0x1A3C288C),
  );

  canvas.save();
  canvas.translate(n.x, n.y);
  canvas.rotate(n.rotation);
  canvas.scale(n.scaleX, n.scaleY);
  final body = Rect.fromCenter(center: Offset.zero, width: rx * 2, height: ry * 2);
  canvas.drawOval(
    body,
    Paint()
      ..shader = RadialGradient(
        center: const Alignment(-0.35, -0.45),
        radius: 0.9,
        colors: [const Color(0xFFA38BFF), hexColor(look['fill'] as String?)],
      ).createShader(body),
  );

  final eyeY = -ry * 0.12, eyeDx = rx * 0.34, eyeR = rx * 0.2;
  for (final side in [-1.0, 1.0]) {
    final e = Offset(side * eyeDx + n.lookX * 6, eyeY + n.lookY * 4);
    canvas.drawOval(Rect.fromCenter(center: e, width: eyeR * 2, height: eyeR * 2 * (1 - 0.92 * n.blink)),
        Paint()..color = Colors.white);
    if (n.blink < 0.6) {
      final pupil = e + Offset(n.lookX, n.lookY) * (eyeR * 0.45);
      canvas.drawCircle(pupil, eyeR * (0.48 + 0.12 * n.interest), Paint()..color = const Color(0xFF1D1B29));
      canvas.drawCircle(pupil - Offset(eyeR * 0.18, eyeR * 0.2), eyeR * 0.13, Paint()..color = Colors.white);
    }
  }
  final smile = 4 + 10 * n.interest;
  final mouth = Path()
    ..moveTo(-rx * 0.16 + n.lookX * 5, ry * 0.3)
    ..quadraticBezierTo(n.lookX * 5, ry * 0.3 + smile, rx * 0.16 + n.lookX * 5, ry * 0.3);
  canvas.drawPath(
      mouth,
      Paint()
        ..color = const Color(0xFF1D1B29)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 3.5
        ..strokeCap = StrokeCap.round);
  final cheek = Paint()..color = Color.fromRGBO(255, 140, 190, 0.25 + 0.35 * n.interest);
  for (final side in [-1.0, 1.0]) {
    canvas.drawOval(
        Rect.fromCenter(center: Offset(side * rx * 0.55 + n.lookX * 4, ry * 0.18), width: rx * 0.22, height: ry * 0.14),
        cheek);
  }
  canvas.restore();
}

// ---------------------------------------------------------------------------
// Shy Delete button

class ShyDeleteDemo extends StatelessWidget {
  const ShyDeleteDemo({super.key});

  @override
  Widget build(BuildContext context) =>
      SceneLoader(asset: 'assets/shy-delete.teq.json', builder: (s) => _DeletePage(scene: s));
}

class _DeletePage extends StatefulWidget {
  const _DeletePage({required this.scene});
  final TeqliScene scene;

  @override
  State<_DeletePage> createState() => _DeletePageState();
}

class _DeletePageState extends State<_DeletePage> {
  final controller = TeqliController();
  final stats = TeqliStats();
  final text = TextEditingController();
  late final int btn = widget.scene.nodeIndex('n_delete');
  bool confirmed = false;
  bool deleted = false;
  bool reduce = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    reduce = MediaQuery.disableAnimationsOf(context);
    widget.scene.setInput('reduceMotion', reduce);
    controller.wake();
  }

  void _changed(String v) {
    setState(() => confirmed = v.trim() == 'DELETE');
    widget.scene.setInput('confirmed', confirmed);
    controller.wake();
  }

  void _delete() {
    setState(() => deleted = true);
    Future.delayed(const Duration(milliseconds: 2200), () {
      if (!mounted) return;
      text.clear();
      _changed('');
      setState(() => deleted = false);
    });
  }

  @override
  Widget build(BuildContext context) {
    final board = widget.scene.board;
    final bw = (board['width'] as num).toDouble();
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: LayoutBuilder(builder: (context, c) {
            final k = c.maxWidth / bw; // board px -> screen px
            return Stack(children: [
              TeqliView(
                scene: widget.scene,
                controller: controller,
                stats: stats,
                paint: (canvas, scene) => paintDelete(canvas, scene, deleted: deleted, disabled: reduce && !confirmed),
                onEvent: (e) {
                  if (e == 'n_delete:delete') _delete();
                },
              ),
              if (!deleted)
                Positioned(
                  left: 170 * k,
                  top: 222 * k,
                  width: 460 * k,
                  height: 44 * k,
                  child: TextField(
                    controller: text,
                    onChanged: _changed,
                    onSubmitted: (_) => confirmed ? _delete() : null,
                    textAlignVertical: TextAlignVertical.center,
                    style: TextStyle(fontFamily: 'monospace', fontSize: 17 * k, fontWeight: FontWeight.w600, letterSpacing: 1.2),
                    decoration: InputDecoration(
                      hintText: 'Type DELETE',
                      isDense: true,
                      contentPadding: EdgeInsets.symmetric(horizontal: 14 * k, vertical: 11 * k),
                      constraints: BoxConstraints.tightFor(height: 44 * k),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10 * k),
                        borderSide: BorderSide(color: confirmed ? const Color(0xFF2FB36D) : const Color(0xFFDCD8EA), width: 2),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(10 * k),
                        borderSide: BorderSide(color: confirmed ? const Color(0xFF2FB36D) : const Color(0xFF7C5CFF), width: 2),
                      ),
                    ),
                  ),
                ),
            ]);
          }),
        ),
        const SizedBox(height: 8),
        StatsLine(stats: stats, extra: () => 'state ${widget.scene.state(btn)}'),
        const SizedBox(height: 12),
        Semantics(
          button: true,
          enabled: confirmed,
          label: 'Delete',
          child: const Text(
            'Try to tap Delete. Then type DELETE. The button is shy until the app sets the "confirmed" input.',
            style: TextStyle(color: Color(0xFF6B6880)),
          ),
        ),
      ],
    );
  }
}

void paintDelete(Canvas canvas, TeqliScene scene, {required bool deleted, required bool disabled}) {
  final board = scene.board;
  final w = (board['width'] as num).toDouble(), h = (board['height'] as num).toDouble();
  canvas.drawRect(Rect.fromLTWH(0, 0, w, h), Paint()..color = hexColor(board['background'] as String?));

  final m = scene.nodes.firstWhere((n) => n['id'] == 'n_modal')['look'] as Map<String, dynamic>;
  final modal = RRect.fromRectAndRadius(
    Rect.fromCenter(center: Offset((m['x'] as num).toDouble(), (m['y'] as num).toDouble()), width: (m['width'] as num).toDouble(), height: (m['height'] as num).toDouble()),
    Radius.circular((m['cornerRadius'] as num).toDouble()),
  );
  canvas.drawRRect(modal.shift(const Offset(0, 12)), Paint()
    ..color = const Color(0x1F14102A)
    ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 20));
  canvas.drawRRect(modal, Paint()..color = Colors.white);

  void text(String s, Offset at, double size, Color color, {FontWeight weight = FontWeight.w400, bool center = false}) {
    final tp = TextPainter(
      text: TextSpan(text: s, style: TextStyle(fontSize: size, color: color, fontWeight: weight)),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, center ? at - Offset(tp.width / 2, tp.height / 2) : at);
  }

  if (deleted) {
    text('Deleted.', modal.center - const Offset(0, 14), 24, const Color(0xFF1D1B29), weight: FontWeight.w600, center: true);
    text("(Not really. It's a demo.)", modal.center + const Offset(0, 18), 16, const Color(0xFF6B6880), center: true);
    return;
  }
  text('Delete “launch-poster.teq”?', Offset(modal.left + 30, modal.top + 32), 22, const Color(0xFF1D1B29), weight: FontWeight.w600);
  text("This can't be undone. Type DELETE to confirm.", Offset(modal.left + 30, modal.top + 74), 15, const Color(0xFF6B6880));

  final def = scene.nodes.firstWhere((n) => n['id'] == 'n_delete')['look'] as Map<String, dynamic>;
  final i = scene.nodeIndex('n_delete');
  final n = scene.node(i);
  final bw = (def['width'] as num).toDouble(), bh = (def['height'] as num).toDouble();
  canvas.save();
  canvas.translate(n.x, n.y);
  canvas.rotate(n.rotation);
  canvas.scale(n.scaleX, n.scaleY);
  final r = RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: bw, height: bh), Radius.circular((def['cornerRadius'] as num).toDouble()));
  if (!disabled) {
    canvas.drawRRect(r.shift(const Offset(0, 4)), Paint()
      ..color = const Color(0x59E5484D)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7));
  }
  canvas.drawRRect(r, Paint()..color = disabled ? const Color(0xFFD9D6E3) : hexColor(def['fill'] as String?));
  text(def['text'] as String, const Offset(0, 1), (def['fontSize'] as num).toDouble(),
      disabled ? const Color(0xFF8F8BA3) : hexColor(def['textColor'] as String?),
      weight: FontWeight.w600, center: true);
  canvas.restore();
}

// ---------------------------------------------------------------------------
// A file saved by the editor, played as it is

class FileDemo extends StatefulWidget {
  const FileDemo({super.key});

  @override
  State<FileDemo> createState() => _FileDemoState();
}

class _FileDemoState extends State<FileDemo> {
  final stats = TeqliStats();
  final events = ValueNotifier<String>('none yet');
  final controller = TeqliController();
  String file = 'button-and-mascot';

  /// What the examples' apps would set.
  static const inputs = {
    'saved-message': 'show', 'notification-bell': 'unread', 'shy-delete': 'confirmed', 'button-and-mascot': 'happy',
  };
  static const files = [
    'button-and-mascot', 'effects', 'toggle-switch', 'like-button', 'notification-bell', 'saved-message', 'profile-card',
    'button-set', 'loading-dots', 'living-gradient', 'mascot', 'cat', 'curious-blob', 'shy-delete',
  ];
  late final on = <String>{'notification-bell'};

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: TeqliView.asset(
              'assets/$file.teq.json',
              key: ValueKey(file),
              controller: controller,
              stats: stats,
              inputs: {?inputs[file]: on.contains(file)},
              onEvent: (e) => events.value = e,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              for (final f in files)
                ChoiceChip(label: Text(f), selected: f == file, onSelected: (_) => setState(() => file = f)),
            ],
          ),
          if (inputs[file] case final id?)
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(id),
              value: on.contains(file),
              onChanged: (v) => setState(() => v ? on.add(file) : on.remove(file)),
            ),
          const SizedBox(height: 10),
          StatsLine(stats: stats),
          const SizedBox(height: 10),
          ValueListenableBuilder(valueListenable: events, builder: (_, e, _) => Text('Last event: $e')),
        ],
      );
}
