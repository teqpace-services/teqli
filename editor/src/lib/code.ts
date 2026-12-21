// Code to paste: the whole design through a Teqli player, or one movement on its own
// with nothing to install.
import { isColour } from "./animate";
import { type Doc, type Ease, find, type Key, type TeqNode, type Track } from "./model";

export const PLATFORMS = [["web", "Web page"], ["react", "React"], ["flutter", "Flutter"], ["compose", "Android, Compose"], ["swiftui", "iOS, SwiftUI"], ["native", "React Native"]] as const;
export type Platform = (typeof PLATFORMS)[number][0];
export const MOVES = [["css", "CSS"], ["flutter", "Flutter"], ["compose", "Android, Compose"], ["swiftui", "iOS, SwiftUI"]] as const;
export type MoveKind = (typeof MOVES)[number][0];

/** How to play the file in an app. `file` is its name, `player` where the web player is served from. */
export function playerCode(doc: Doc, platform: Platform, file: string, player: string): string {
  const { width, height } = doc.board, inputs = doc.inputs ?? [];
  const first = inputs[0], on = first?.type === "number" ? "1" : "true";
  const name = file.replace(/\.teq\.json$/, "");
  switch (platform) {
    case "web": return `<script type="module" src="${player}"></script>
<teqli-player id="design" src="${file}" style="max-width: ${width}px"></teqli-player>

<script type="module">
  const design = document.getElementById("design");
  design.addEventListener("teqli", (e) => console.log(e.detail.node, e.detail.event));${first ? `
  // Tell the design what is happening in your page:
  design.setInput("${first.id}", ${on});` : ""}
</script>`;
    case "react": return `// npm install @teqpace/teqli
import { useEffect, useRef } from "react";
import "@teqpace/teqli/player";

export function Design({ onEvent }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, heard = (e) => onEvent?.(e.detail);
    el.addEventListener("teqli", heard);
    return () => el.removeEventListener("teqli", heard);
  }, [onEvent]);${first ? `
  // ref.current.setInput("${first.id}", ${on}) tells the design what is happening.` : ""}
  return <teqli-player ref={ref} src="/${file}" style={{ maxWidth: ${width} }} />;
}`;
    case "flutter": return `// flutter pub add teqli, then list assets/${file} in pubspec.yaml
import 'package:teqli/teqli.dart';

final controller = TeqliController();

TeqliView.asset(
  'assets/${file}',
  controller: controller,
  onEvent: (event) => print(event),
)${first ? `

// controller.setInput('${first.id}', ${on});` : ""}`;
    case "compose": return `// Put ${file} in src/main/assets
import com.teqpace.teqli.TeqliView
import com.teqpace.teqli.rememberTeqliController

@Composable
fun Design() {
    val controller = rememberTeqliController()
    TeqliView(
        asset = "${file}",
        controller = controller,
        modifier = Modifier.fillMaxWidth().aspectRatio(${width}f / ${height}f),
        onEvent = { event -> println(event) },
    )${first ? `
    // controller.setInput("${first.id}", ${on})` : ""}
}`;
    case "swiftui": return `// Add ${file} to your app target
import SwiftUI
import Teqli

struct Design: View {
    @StateObject private var teqli = TeqliController()
    var body: some View {
        TeqliView("${name}.teq", controller: teqli) { event in print(event) }
            .aspectRatio(${width} / ${height}, contentMode: .fit)${first ? `
        // teqli.setInput("${first.id}", ${on})` : ""}
    }
}`;
    case "native": return `// npm install @teqpace/teqli-react-native react-native-webview
import { TeqliView } from "@teqpace/teqli-react-native";
import design from "./${file}";

export function Design() {
  return (
    <TeqliView
      document={design}
      style={{ width: "100%", aspectRatio: ${width} / ${height} }}${first ? `
      inputs={{ ${/^[a-z_$][\w$]*$/i.test(first.id) ? first.id : JSON.stringify(first.id)}: ${on} }}` : ""}
      onEvent={(event) => console.log(event)}
    />
  );
}`;
  }
}

// ---- one movement ---------------------------------------------------------------

const CURVES: Record<string, number[]> = { linear: [0, 0, 1, 1], in: [0.42, 0, 1, 1], out: [0, 0, 0.58, 1], inOut: [0.42, 0, 0.58, 1], back: [0.34, 1.56, 0.64, 1] };
const curve = (e: Ease | undefined) => (e === "hold" ? null : Array.isArray(e) ? e : CURVES[e ?? "inOut"]);
const word = (s: string) => s.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "move";
const Pascal = (s: string) => { const t = word(s).split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(""); return /^\d/.test(t) ? `Move${t}` : t; };
const f = (v: number) => { const s = String(+v.toFixed(3)); return s; };
const dec = (v: number) => { const s = f(v); return s.includes(".") ? s : `${s}.0`; };

/** A track as legs from start to end, filling the waits at either side. */
function legs(keys: Key[], length: number) {
  const all = [...keys];
  if (all[0].t > 0) all.unshift({ t: 0, v: all[0].v, ease: "hold" });
  if (all.at(-1)!.t < length) all.push({ t: length, v: all.at(-1)!.v });
  return all.slice(1).map((k, i) => ({ from: all[i].v, to: k.v, at: all[i].t, seconds: k.t - all[i].t, curve: curve(all[i].ease), still: all[i].v === k.v }));
}

export interface Movement { name: string; seconds: number; loop: boolean; tracks: Track[] }
export function movements(doc: Doc, node: TeqNode): Movement[] {
  return (doc.timelines ?? []).map((t) => ({ name: t.id, seconds: t.duration, loop: !!t.loop, tracks: (node.tracks ?? []).filter((k) => k.timeline === t.id && k.keys.length) })).filter((m) => m.tracks.length);
}

const ORDER = ["x", "y", "rotation", "scale", "scaleX", "scaleY", "opacity", "fill", "stroke", "textColor", "write"];
const sorted = (m: Movement) => [...m.tracks].sort((a, b) => ORDER.indexOf(a.property) - ORDER.indexOf(b.property));

export function moveCode(doc: Doc, id: string, timeline: string, kind: MoveKind): string {
  const node = find(doc, id)!, m = movements(doc, node).find((x) => x.name === timeline)!, all = sorted(m);
  const plain = all.filter((t) => !isColour(t.property) && t.property !== "write"), left = all.filter((t) => isColour(t.property)).length, writes = all.some((t) => t.property === "write");
  const note = (mark: string) => (left ? `${mark} Its colour changes are left out here.\n` : "") + (writes ? `${mark} Its words writing themselves in are left out here: show the text a little more each frame.\n` : "");
  const start = (t: Track) => Number(t.keys[0].v);

  if (kind === "css") {
    const name = word(`${node.name ?? id}-${m.name}`);
    const css: Record<string, (v: number | string) => string> = {
      x: (v) => `transform: translateX(${f(+v)}px)`, y: (v) => `transform: translateY(${f(+v)}px)`, rotation: (v) => `transform: rotate(${f(+v)}deg)`,
      scale: (v) => `transform: scale(${f(+v)})`, scaleX: (v) => `transform: scaleX(${f(+v)})`, scaleY: (v) => `transform: scaleY(${f(+v)})`, opacity: (v) => `opacity: ${f(+v)}`,
      fill: (v) => `${node.type === "rect" || node.type === "frame" || node.type === "ellipse" ? "background-color" : "fill"}: ${v}`, stroke: (v) => `border-color: ${v}`, textColor: (v) => `color: ${v}`,
      // Words writing in, shown as a curtain drawn back from the end of the line.
      write: (v) => `clip-path: inset(0 ${f((1 - +v) * 100)}% 0 0)`,
    };
    const frames = all.map((t) => `@keyframes ${name}-${word(t.property)} {\n${legs(t.keys, m.seconds).map((l) =>
      `  ${f((l.at / m.seconds) * 100)}% { ${css[t.property](l.from)}; animation-timing-function: ${l.curve ? `cubic-bezier(${l.curve.join(", ")})` : "step-end"}; }`).join("\n")}\n  100% { ${css[t.property](t.keys.at(-1)!.v)}; }\n}`);
    return `.${name} {\n  animation: ${all.map((t) => `${name}-${word(t.property)} ${f(m.seconds)}s${m.loop ? " infinite" : " both"}`).join(",\n    ")};\n  animation-composition: ${all.map((t) => (ORDER.indexOf(t.property) < 6 ? "add" : "replace")).join(", ")};\n}\n${frames.join("\n")}\n@media (prefers-reduced-motion: reduce) { .${name} { animation: none; } }`;
  }

  if (kind === "swiftui") {
    const name = Pascal(m.name), field: Record<string, string> = { x: "x", y: "y", rotation: "turn", scale: "scale", scaleX: "scaleX", scaleY: "scaleY", opacity: "opacity" };
    const has = (p: string) => plain.some((t) => t.property === p);
    const unit = (v: (number | string)[]) => v.map((x) => `${x}`).join(", ");
    return `// iOS 17 and later. ${m.loop ? "It repeats for as long as it is on screen." : "Change \`trigger\` to play it."}
${note("//")}struct ${name}Values {
${plain.map((t) => `    var ${field[t.property]} = ${dec(start(t))}`).join("\n")}
}

extension View {
    func ${name[0].toLowerCase() + name.slice(1)}(${m.loop ? "" : "trigger: some Equatable"}) -> some View {
        keyframeAnimator(initialValue: ${name}Values()${m.loop ? ", repeating: true" : ", trigger: trigger"}) { view, v in
            view${has("scale") ? "\n                .scaleEffect(v.scale)" : ""}${has("scaleX") || has("scaleY") ? `\n                .scaleEffect(x: ${has("scaleX") ? "v.scaleX" : "1"}, y: ${has("scaleY") ? "v.scaleY" : "1"})` : ""}${has("rotation") ? "\n                .rotationEffect(.degrees(v.turn))" : ""}${has("x") || has("y") ? `\n                .offset(x: ${has("x") ? "v.x" : "0"}, y: ${has("y") ? "v.y" : "0"})` : ""}${has("opacity") ? "\n                .opacity(v.opacity)" : ""}
        } keyframes: { _ in
${plain.map((t) => `            KeyframeTrack(\\.${field[t.property]}) {\n${legs(t.keys, m.seconds).map((l) => l.curve
    ? `                LinearKeyframe(${dec(+l.to)}, duration: ${f(l.seconds)}, timingCurve: .bezier(startControlPoint: UnitPoint(x: ${unit([l.curve[0]])}, y: ${unit([l.curve[1]])}), endControlPoint: UnitPoint(x: ${unit([l.curve[2]])}, y: ${unit([l.curve[3]])})))`
    : `                LinearKeyframe(${dec(+l.from)}, duration: ${f(l.seconds)})\n                MoveKeyframe(${dec(+l.to)})`).join("\n")}\n            }`).join("\n")}
        }
    }
}`;
  }

  if (kind === "compose") {
    const name = Pascal(m.name), ms = (s: number) => Math.round(s * 1000), F = (v: number) => `${f(v)}f`;
    const spec = (t: Track) => `keyframes {\n            durationMillis = ${ms(m.seconds)}\n${legs(t.keys, m.seconds).map((l) => `            ${F(+l.from)} at ${ms(l.at)} using ${l.curve ? `CubicBezierEasing(${l.curve.map(F).join(", ")})` : "Easing { if (it < 1f) 0f else 1f }"}`).join("\n")}\n            ${F(+t.keys.at(-1)!.v)} at ${ms(m.seconds)}\n        }`;
    const layer: Record<string, string> = { x: "translationX = x.value.dp.toPx()", y: "translationY = y.value.dp.toPx()", rotation: "rotationZ = rotation.value", opacity: "alpha = opacity.value" };
    const has = (p: string) => plain.some((t) => t.property === p);
    const scales = (["scaleX", "scaleY"] as const).map((p) => { const by = ["scale", p].filter(has).map((x) => `${x}.value`); return by.length ? `this.${p} = ${by.join(" * ")}` : ""; }).filter(Boolean);
    const apply = [...plain.filter((t) => layer[t.property]).map((t) => layer[t.property]), ...scales].join("\n        ");
    return m.loop
      ? `${note("//")}@Composable
fun Modifier.${name[0].toLowerCase() + name.slice(1)}(): Modifier {
    val move = rememberInfiniteTransition(label = "${m.name}")
${plain.map((t) => `    val ${t.property} = move.animateFloat(
        ${F(start(t))}, ${F(+t.keys.at(-1)!.v)}, label = "${t.property}",
        animationSpec = infiniteRepeatable(${spec(t)}),
    )`).join("\n")}
    return graphicsLayer {
        ${apply}
    }
}`
      : `${note("//")}/** Change [trigger] to play it. */
@Composable
fun Modifier.${name[0].toLowerCase() + name.slice(1)}(trigger: Any?): Modifier {
${plain.map((t) => `    val ${t.property} = remember { Animatable(${F(start(t))}) }`).join("\n")}
    LaunchedEffect(trigger) {
${plain.map((t) => `        launch {\n            ${t.property}.snapTo(${F(start(t))})\n            ${t.property}.animateTo(${F(+t.keys.at(-1)!.v)}, ${spec(t).replace(/\n/g, "\n    ")})\n        }`).join("\n")}
    }
    return graphicsLayer {
        ${apply}
    }
}`;
  }

  const name = Pascal(m.name), has = (p: string) => plain.some((t) => t.property === p), v = (p: string, rest: string) => (has(p) ? `_${p}.value` : rest);
  const seq = (t: Track) => `TweenSequence<double>([\n${legs(t.keys, m.seconds).map((l) =>
    `    TweenSequenceItem(tween: Tween(begin: ${dec(+l.from)}, end: ${dec(+l.to)}).chain(CurveTween(curve: ${l.curve ? `const Cubic(${l.curve.map((x) => f(x)).join(", ")})` : "const Threshold(1.0)"})), weight: ${f(l.seconds)}),`).join("\n")}\n  ]).animate(_move)`;
  const scaleX = [has("scale") && "_scale.value", has("scaleX") && "_scaleX.value"].filter(Boolean).join(" * ") || "1", scaleY = [has("scale") && "_scale.value", has("scaleY") && "_scaleY.value"].filter(Boolean).join(" * ") || "1";
  let body = "child";
  if (has("scale") || has("scaleX") || has("scaleY")) body = `Transform.scale(scaleX: ${scaleX}, scaleY: ${scaleY}, child: ${body})`;
  if (has("rotation")) body = `Transform.rotate(angle: _rotation.value * math.pi / 180, child: ${body})`;
  if (has("x") || has("y")) body = `Transform.translate(offset: Offset(${v("x", "0")}, ${v("y", "0")}), child: ${body})`;
  if (has("opacity")) body = `Opacity(opacity: _opacity.value.clamp(0.0, 1.0), child: ${body})`;
  return `${note("//")}${has("rotation") ? "import 'dart:math' as math;\n" : ""}import 'package:flutter/widgets.dart';

/// ${m.loop ? "Repeats while it is on screen." : "Give it a new [trigger] to play it again."}
class ${name} extends StatefulWidget {
  const ${name}({super.key, required this.child${m.loop ? "" : ", this.trigger"}});
  final Widget child;${m.loop ? "" : "\n  final Object? trigger;"}
  @override
  State<${name}> createState() => _${name}State();
}

class _${name}State extends State<${name}> with SingleTickerProviderStateMixin {
  late final _move = AnimationController(vsync: this, duration: const Duration(milliseconds: ${Math.round(m.seconds * 1000)}))..${m.loop ? "repeat" : "forward"}();
${plain.map((t) => `  late final _${t.property} = ${seq(t)};`).join("\n")}
${m.loop ? "" : `
  @override
  void didUpdateWidget(${name} old) {
    super.didUpdateWidget(old);
    if (old.trigger != widget.trigger) _move.forward(from: 0);
  }
`}
  @override
  void dispose() {
    _move.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
        animation: _move,
        child: widget.child,
        builder: (context, child) => ${body},
      );
}`;
}
