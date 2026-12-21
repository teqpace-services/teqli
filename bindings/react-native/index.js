// Plays a .teq design in React Native, with the web player inside a WebView. MIT OR Apache-2.0.
import { createElement, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Vibration, View } from "react-native";
import { WebView } from "react-native-webview";
import page from "./page.js";

const source = { html: page };
const text = (v) => JSON.stringify(v ?? null);

export const TeqliView = forwardRef(function TeqliView({ document, inputs, theme, style, onEvent, onLoad, onError, ...rest }, ref) {
  const web = useRef(null), [ready, setReady] = useState(false);
  const design = useMemo(() => (typeof document === "string" ? document : JSON.stringify(document)), [document]);
  const run = useCallback((code) => web.current?.injectJavaScript(`${code};true;`), []);
  // Questions wait until the design has loaded, and for the answer to come back as a message.
  const asked = useRef({ next: 1, loaded: false, open: new Map() }).current;
  const ask = useCallback((name, ...args) => new Promise((answer) => {
    const id = asked.next++, code = `teqli.ask(${[id, name, ...args].map(text).join()})`;
    asked.open.set(id, { code, answer });
    if (asked.loaded) run(code);
  }), [asked, run]);
  const again = () => { asked.loaded = false; setReady(false); web.current?.reload(); };

  // Inputs go first, so the design starts with them.
  const given = text(inputs ?? {});
  useEffect(() => { if (ready) run(`teqli.inputs(${given})`); }, [ready, given, run]);
  useEffect(() => { if (ready) run(`teqli.theme(${text(theme)})`); }, [ready, theme, run]);
  useEffect(() => { if (ready && design) { asked.loaded = false; run(`teqli.load(${text(design)})`); } }, [ready, design, asked, run]);
  useImperativeHandle(ref, () => ({
    setInput: (id, value) => run(`teqli.inputs(${text({ [id]: value })})`),
    play: (timeline) => run(`teqli.play(${text(timeline)})`),
    stop: (timeline) => run(`teqli.stop(${text(timeline)})`),
    input: (id) => ask("input", id),
    value: (id) => ask("value", id),
    setValue: (id, value) => ask("setValue", id, value),
    values: () => ask("values"),
    check: () => ask("check"),
  }), [run, ask]);

  const onMessage = (e) => {
    let m;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.ready) setReady(true);
    else if (m.event) onEvent?.(m.event);
    // A design's buzz. Android takes the short pattern; iPhones have only a long buzz here, so they stay still.
    else if (m.buzz) { if (Platform.OS === "android") Vibration.vibrate([0, ...m.buzz]); }
    else if (m.answer) { asked.open.get(m.answer)?.answer(m.value); asked.open.delete(m.answer); }
    else if (m.loaded) { asked.loaded = true; for (const q of asked.open.values()) run(q.code); onLoad?.(); }
    else if (m.error) onError ? onError(new Error(m.error)) : console.error(`TeqliView: ${m.error}`);
  };
  return createElement(View, { ...rest, style: [styles.box, style] }, createElement(WebView, {
    ref: web, source, onMessage, style: styles.web, originWhitelist: ["*"], scrollEnabled: false, bounces: false, overScrollMode: "never",
    // So that check() can open the keyboard at the first wrong field, and so that a list around it doesn't take over a drag.
    keyboardDisplayRequiresUserAction: false, nestedScrollEnabled: /"drag"\s*:/.test(design ?? ""),
    // The phone may close a WebView's process to save memory: start it again.
    onContentProcessDidTerminate: again,
    onRenderProcessGone: again,
  }));
});

const styles = StyleSheet.create({ box: { overflow: "hidden" }, web: { flex: 1, backgroundColor: "transparent" } });
