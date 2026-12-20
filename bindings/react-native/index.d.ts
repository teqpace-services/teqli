import type { ForwardRefExoticComponent, RefAttributes } from "react";
import type { ViewProps } from "react-native";

export interface TeqliEvent { /** The layer's id. */ node: string; /** What it said, such as "pressed". */ event: string; /** With a field's "changed" and "done": what it holds. */ value?: string }
export interface TeqliViewProps extends ViewProps {
  /** A .teq design, as an object or as text. */
  document: object | string;
  /** Values for the design's inputs, by name. */
  inputs?: Record<string, boolean | number>;
  /** Left out, it follows the phone. */
  theme?: "light" | "dark";
  onEvent?: (event: TeqliEvent) => void;
  onLoad?: () => void;
  onError?: (error: Error) => void;
}
export interface TeqliHandle {
  setInput(id: string, value: boolean | number): void;
  play(timeline: string): void;
  stop(timeline: string): void;
  // The design runs in a WebView, so answers come a moment later. Asked before it has loaded, they wait for that.
  /** An input's value now, whether the app or the design set it. Booleans are 0 or 1. */
  input(id: string): Promise<number | undefined>;
  /** What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31". */
  value(id: string): Promise<string | undefined>;
  /** Put text into a field. False if this screen has no such field. Sends no event. */
  setValue(id: string, value: string | number): Promise<boolean>;
  /** What every field holds, by node id. */
  values(): Promise<Record<string, string>>;
  /** Check every field that shows: marks the wrong ones, goes to the first, and says whether all are fine. */
  check(): Promise<boolean>;
}
export const TeqliView: ForwardRefExoticComponent<TeqliViewProps & RefAttributes<TeqliHandle>>;
