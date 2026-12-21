// Real text fields over the fields of a design, and what screen readers find in it. MIT OR Apache-2.0.

import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import 'core.dart';
import 'form.dart';
import 'paint.dart' show directionOf, textStyleOf;

/// What was typed, as the controls tell it.
class Typing {
  Typing(this.scene, this.heard);
  final TeqliScene scene;

  /// Something changed: send what there is to hear, and step the scene.
  final VoidCallback heard;
  final nodes = <Field, FocusNode>{};

  void drop() => nodes.values.where((n) => n.hasFocus).firstOrNull?.unfocus();

  /// After a check, the first field that is wrong gets the focus.
  void settleFocus() {
    final f = scene.form.goTo;
    scene.form.goTo = null;
    nodes[f]?.requestFocus();
  }

  /// Return: on to the next field, or done.
  void done(Field f) {
    scene.form.said.add('${f.id}:done');
    heard();
    if (nodes[f]?.hasFocus != true) return; // the app has taken it somewhere
    final rest = scene.form.fields.skipWhile((x) => x != f).skip(1);
    final next = rest.where((x) => x.controlled && !scene.form.isOff(x)).firstOrNull;
    if (next != null) {
      nodes[next]?.requestFocus();
    } else if (f.kind != 'search') {
      drop();
    }
  }
}

/// Follows a node: as big as its box, placed, turned and scaled the way it is drawn.
class Follow extends StatelessWidget {
  const Follow({super.key, required this.scene, required this.i, required this.k, required this.frame, required this.child, this.fades = false});
  final TeqliScene scene;
  final int i;

  /// How many logical pixels a board unit covers.
  final double k;
  final Listenable frame;
  final bool fades;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final look = scene.nodes[i]['look'];
    double size(String key) => look is Map && look[key] is num ? math.max(1, (look[key] as num) * k) : 1;
    final w = size('width'), h = size('height');
    return Positioned(
      left: 0,
      top: 0,
      width: w,
      height: h,
      child: AnimatedBuilder(
        animation: frame,
        child: child,
        builder: (context, child) {
          final v = scene.node(i);
          return Transform(
            origin: Offset(w / 2, h / 2),
            transform: Matrix4.translationValues(v.x * k - w / 2, v.y * k - h / 2, 0)
              ..rotateZ(v.rotation)
              ..multiply(Matrix4.diagonal3Values(v.scaleX, v.scaleY, 1)),
            child: fades ? Opacity(opacity: v.opacity.clamp(0, 1), child: child) : child,
          );
        },
      ),
    );
  }
}

/// The control of one field.
class FieldBox extends StatefulWidget {
  const FieldBox({super.key, required this.typing, required this.field, required this.k, required this.frame, required this.last});
  final Typing typing;
  final Field field;
  final double k;
  final Listenable frame;
  final bool last;

  @override
  State<FieldBox> createState() => _FieldBoxState();
}

/// What its looks depend on. It's only built again when one of these changes.
typedef _Seen = ({Rect? place, bool off, bool shown, Color color, bool wrong, TextDirection direction});

class _FieldBoxState extends State<FieldBox> {
  late final _text = TextEditingController(text: _f.shown());
  late final _focus = FocusNode(debugLabel: _f.id)..addListener(_focused);
  late _Seen _seen = _look();
  bool _picking = false;

  Field get _f => widget.field;
  SceneForm get _form => widget.typing.scene.form;

  _Seen _look() {
    final place = _form.place(_f);
    _f.controlled = place != null;
    return (
      place: place,
      off: _form.isOff(_f),
      shown: _form.isShown(_f),
      color: widget.typing.scene.node(_f.i).textColor,
      wrong: _f.wrong,
      direction: directionOf(_f.value),
    );
  }

  @override
  void initState() {
    super.initState();
    widget.typing.nodes[_f] = _focus;
    widget.frame.addListener(_follow);
  }

  @override
  void dispose() {
    widget.frame.removeListener(_follow);
    widget.typing.nodes.remove(_f);
    _f.controlled = false;
    _focus.dispose();
    _text.dispose();
    super.dispose();
  }

  void _follow() {
    final now = _look();
    // The app may have changed the value. What is being typed is left alone.
    final busy = _text.value.composing.isValid || (_f.kind == 'date' && _f.value.isEmpty && _focus.hasFocus);
    if (!busy && _text.text != _f.shown()) _put(_f.shown());
    if (now == _seen) return;
    setState(() => _seen = now);
    if (_focus.hasFocus && (now.place == null || now.off)) _focus.unfocus();
  }

  void _put(String text, [int? caret]) =>
      _text.value = TextEditingValue(text: text, selection: TextSelection.collapsed(offset: caret ?? text.length));

  void _focused() {
    if (_picking || _focus.hasFocus == _f.focused) return;
    _form.focus(_f, _focus.hasFocus);
    if (!_focus.hasFocus && _f.value.isEmpty) _put('');
    widget.typing.heard();
  }

  void _edited(String raw) {
    final now = _f.retype(raw, _text.selection.baseOffset);
    // Letters still being put together are left alone, and a date only counts once it's whole.
    final keep = (!_f.isNumber && _text.value.composing.isValid) || (_f.kind == 'date' && now.value.isEmpty);
    _form.type(_f, now.value);
    if (!keep && now.text != raw) _put(now.text, now.caret);
    widget.typing.heard();
  }

  /// A calendar, where the app has the words for one. Elsewhere a date is typed.
  bool _hasCalendar(BuildContext context) =>
      Localizations.of<MaterialLocalizations>(context, MaterialLocalizations) != null && Navigator.maybeOf(context) != null;

  Future<void> _pick() async {
    if (_picking || _seen.off) return;
    _picking = true;
    final day = await showDatePicker(
      context: context,
      initialDate: DateTime.tryParse(_f.value) ?? DateTime.now(),
      firstDate: DateTime(1900),
      lastDate: DateTime(2200),
    );
    _picking = false;
    if (!mounted) return;
    if (day != null) {
      _put(day.toIso8601String().substring(0, 10));
      _edited(_text.text);
    }
    _focused();
  }

  @override
  Widget build(BuildContext context) {
    final look = widget.typing.scene.nodes[_f.i]['look'] as Map<String, dynamic>;
    final kind = _f.kind, long = kind == 'long', secret = kind == 'password', auto = _f.def['autofill'] != false;
    final calendar = kind == 'date' && _hasCalendar(context), plain = secret || kind == 'email' || kind == 'code';
    Widget control = TextField(
      controller: _text,
      focusNode: _focus,
      enabled: _seen.place != null && !_seen.off,
      decoration: null,
      style: textStyleOf(look, scale: widget.k, color: _seen.color),
      strutStyle: StrutStyle.disabled,
      cursorColor: _seen.color,
      textAlign: switch (look['align']) { 'left' => TextAlign.left, 'right' => TextAlign.right, _ => TextAlign.center },
      textDirection: _seen.direction,
      obscureText: secret && !_seen.shown,
      autocorrect: !plain,
      // On Android, Flutter mixes "no suggestions" into the kind of keyboard, and an email field loses its @ key.
      enableSuggestions: !plain || kind == 'email',
      maxLines: long ? null : 1,
      expands: long,
      textAlignVertical: long ? TextAlignVertical.top : null,
      keyboardType: switch (kind) {
        'email' => TextInputType.emailAddress,
        'phone' => TextInputType.phone,
        'code' => TextInputType.number,
        'amount' => const TextInputType.numberWithOptions(decimal: true),
        'number' => const TextInputType.numberWithOptions(decimal: true, signed: true),
        'date' => calendar ? TextInputType.none : TextInputType.datetime,
        'long' => TextInputType.multiline,
        _ => TextInputType.text,
      },
      textInputAction: switch (kind) {
        'long' => TextInputAction.newline,
        'search' => TextInputAction.search,
        _ => widget.last ? TextInputAction.done : TextInputAction.next,
      },
      autofillHints: !auto
          ? null
          : switch (kind) {
              'email' => const [AutofillHints.email],
              'password' => const [AutofillHints.password],
              'phone' => const [AutofillHints.telephoneNumber],
              'code' => const [AutofillHints.oneTimeCode],
              _ => const <String>[],
            },
      onTap: calendar ? _pick : null,
      onChanged: _edited,
      onEditingComplete: () {}, // what comes next is ours to say
      onSubmitted: long ? null : (_) => widget.typing.done(_f),
    );
    if (!long) control = Center(child: control);
    final place = _seen.place, wrong = _f.def['wrong'];
    control = Material(
      type: MaterialType.transparency,
      child: Semantics(
        label: _f.label,
        hint: _seen.wrong && wrong is String ? wrong : null,
        validationResult: _seen.wrong ? SemanticsValidationResult.invalid : SemanticsValidationResult.none,
        child: control,
      ),
    );
    // An app without Material still has no words for "Paste".
    if (Localizations.of<MaterialLocalizations>(context, MaterialLocalizations) == null) {
      control = Localizations(
        locale: const Locale('en'),
        delegates: const [DefaultWidgetsLocalizations.delegate, DefaultMaterialLocalizations.delegate],
        child: control,
      );
    }
    return Visibility(
      visible: place != null,
      maintainState: true,
      child: ClipRect(clipper: _Cut(place, widget.k), child: control),
    );
  }
}

/// Cuts a control off at the edges of the frames it's in.
class _Cut extends CustomClipper<Rect> {
  const _Cut(this.place, this.k);
  final Rect? place;
  final double k;

  @override
  Rect getClip(Size size) {
    final r = place;
    if (r == null) return Offset.zero & size;
    return Rect.fromLTRB(r.left * k, r.top * k, r.right * k, r.bottom * k).shift(size.center(Offset.zero));
  }

  @override
  bool shouldReclip(_Cut old) => old.place != place || old.k != k;
}

/// An empty box over a part, for screen readers to find. Nothing is drawn, and fingers go through.
class PartBox extends StatelessWidget {
  const PartBox(this.heard, {super.key, required this.form, required this.press, required this.slide});
  final Heard heard;
  final SceneForm form;
  final void Function(Part) press;
  final void Function(Part, int by) slide;

  @override
  Widget build(BuildContext context) {
    final p = heard.part, role = p.role, can = !heard.off, slides = p.slides != null && can;
    final toggle = role == 'checkbox' || role == 'switch';
    return Semantics(
      container: true,
      label: heard.label,
      value: heard.value,
      increasedValue: slides ? SceneForm.percent(form.next(p, 1)) : null,
      decreasedValue: slides ? SceneForm.percent(form.next(p, -1)) : null,
      enabled: p.access['off'] == null ? null : can,
      button: role == 'button' || role == 'tab' ? true : null,
      checked: role == 'checkbox' ? heard.on ?? false : null,
      toggled: role == 'switch' ? heard.on ?? false : null,
      selected: toggle ? null : heard.on,
      slider: role == 'slider' ? true : null,
      image: role == 'image' ? true : null,
      header: role == 'heading' ? true : null,
      onTap: p.press && can ? () => press(p) : null,
      onIncrease: slides ? () => slide(p, 1) : null,
      onDecrease: slides ? () => slide(p, -1) : null,
      child: const SizedBox.expand(),
    );
  }
}
