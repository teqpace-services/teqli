// Several colours melting into each other. The editor paints it as a picture, so every player can show it.
import type { Asset, Mesh } from "./model";

export const SIDE = 160;
const line = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const curve = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** OKLab, where mixed colours stay lively instead of going grey. */
function toLab(hex: string): number[] {
  const [r, g, b] = [1, 3, 5].map((i) => line(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function toRgb([L, a, b]: number[]): number[] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.min(255, Math.max(0, curve(Math.max(0, v)) * 255)));
}

export function paintMesh(mesh: Mesh, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4), dots = mesh.points.map((p) => ({ ...p, lab: toLab(p.color) }));
  for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 4) {
    const u = (x + 0.5) / width, v = (y + 0.5) / height;
    let sum = 0, l = 0, a = 0, b = 0;
    for (const d of dots) { const w = 1 / ((d.x - u) ** 2 + (d.y - v) ** 2 + 0.004) ** 1.6; sum += w; l += d.lab[0] * w; a += d.lab[1] * w; b += d.lab[2] * w; }
    // A little noise under one step of colour, or long blends show bands.
    const grain = (((x * 7 + y * 13) % 16) / 16 - 0.5) * 0.9;
    const rgb = toRgb([l / sum, a / sum, b / sum]);
    out[o] = rgb[0] + grain; out[o + 1] = rgb[1] + grain; out[o + 2] = rgb[2] + grain; out[o + 3] = 255;
  }
  return out;
}

export function meshPicture(mesh: Mesh): Asset {
  const c = document.createElement("canvas");
  c.width = c.height = SIDE;
  c.getContext("2d")!.putImageData(new ImageData(paintMesh(mesh, SIDE, SIDE) as Uint8ClampedArray<ArrayBuffer>, SIDE, SIDE), 0, 0);
  return { type: "image/png", data: c.toDataURL("image/png").split(",")[1], name: "Soft colours", width: SIDE, height: SIDE };
}

export const startMesh = (colours: string[]): Mesh => {
  const c = [...new Set([...colours.map((x) => x.slice(0, 7).toUpperCase()), "#BC2229", "#F4B23E", "#2E7D5B", "#2D6CDF", "#011B33"])];
  return { points: [[0.12, 0.15], [0.88, 0.1], [0.5, 0.5], [0.1, 0.88], [0.9, 0.9]].map(([x, y], i) => ({ x, y, color: c[i] })) };
};
