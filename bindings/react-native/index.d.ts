import type { ForwardRefExoticComponent, RefAttributes } from "react";
import type { ViewProps } from "react-native";

export interface TeqliEvent { /** The layer's id. */ node: string; /** What it said, such as "pressed". */ event: string }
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
}
export const TeqliView: ForwardRefExoticComponent<TeqliViewProps & RefAttributes<TeqliHandle>>;
