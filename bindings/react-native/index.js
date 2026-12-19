// Plays a .teq design in React Native, with the web player inside a WebView. MIT OR Apache-2.0.
import { createElement, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import page from "./page.js";

const source = { html: page };
const text = (v) => JSON.stringify(v ?? null);

export const TeqliView = forwardRef(function TeqliView({ document, inputs, theme, style, onEvent, onLoad, onError, ...rest }, ref) {
  const web = useRef(null), [ready, setReady] = useState(false);
  const design = useMemo(() => (typeof document === "string" ? document : JSON.stringify(document)), [document]);
  const run = useCallback((code) => web.current?.injectJavaScript(`${code};true;`), []);

  // Inputs go first, so the design starts with them.
  const given = text(inputs ?? {});
  useEffect(() => { if (ready) run(`teqli.inputs(${given})`); }, [ready, given, run]);
  useEffect(() => { if (ready) run(`teqli.theme(${text(theme)})`); }, [ready, theme, run]);
  useEffect(() => { if (ready && design) run(`teqli.load(${text(design)})`); }, [ready, design, run]);
  useImperativeHandle(ref, () => ({
    setInput: (id, value) => run(`teqli.inputs(${text({ [id]: value })})`),
    play: (timeline) => run(`teqli.play(${text(timeline)})`),
    stop: (timeline) => run(`teqli.stop(${text(timeline)})`),
  }), [run]);

  const onMessage = (e) => {
    let m;
    try { m = JSON.parse(e.nativeEvent.data); } catch { return; }
    if (m.ready) setReady(true);
    else if (m.event) onEvent?.(m.event);
    else if (m.loaded) onLoad?.();
    else if (m.error) onError ? onError(new Error(m.error)) : console.error(`TeqliView: ${m.error}`);
  };
  return createElement(View, { ...rest, style: [styles.box, style] }, createElement(WebView, {
    ref: web, source, onMessage, style: styles.web, originWhitelist: ["*"], scrollEnabled: false, bounces: false, overScrollMode: "never",
    // The phone may close a WebView's process to save memory: start it again.
    onContentProcessDidTerminate: () => { setReady(false); web.current?.reload(); },
    onRenderProcessGone: () => { setReady(false); web.current?.reload(); },
  }));
});

const styles = StyleSheet.create({ box: { overflow: "hidden" }, web: { flex: 1, backgroundColor: "transparent" } });
