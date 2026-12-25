// Draws any .teq v0 document with Core Graphics. Matches shapeSvg in bindings/web/player.js
// and bindings/flutter/lib/src/paint.dart. MIT OR Apache-2.0.
import CoreGraphics
import CoreImage
import CoreText
import Foundation
import ImageIO
#if canImport(UIKit)
import UIKit
#else
import AppKit
#endif

/// Everything a scene needs besides its live numbers: pictures, outlines, fonts.
final class Drawing {
    typealias Object = TeqliScene.Object
    private unowned let scene: TeqliScene
    private let nodes: [Object], looks: [Object], types: [String]
    private(set) var clippers: [[Int]] = [], hidden = Set<Int>()
    private var outlines = [String: CGPath](), images = [String: CGImage](), fonts = [String: [(weight: CGFloat, font: CTFontDescriptor)]]()
    private var softened = [Int: (key: [Float], image: CGImage?, box: CGRect)](), shadows = [Int: (key: [Float], image: CGImage?, box: CGRect)](), more = [String: (key: [Float], image: CGImage?, box: CGRect)]()
    private static let filters = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])

    init(_ scene: TeqliScene) {
        self.scene = scene
        nodes = scene.nodes
        looks = nodes.map { object($0["look"]) }
        types = nodes.map { $0["type"] as? String ?? "" }
        let at = Dictionary(nodes.enumerated().compactMap { i, n in (n["id"] as? String).map { ($0, i) } }, uniquingKeysWith: { a, _ in a })
        func index(_ v: Any?) -> Int? { (v as? String).flatMap { at[$0] } }
        hidden = Set(nodes.compactMap { index($0["mask"]) })
        clippers = nodes.indices.map { i in
            var out = [Int](), j: Int? = i, depth = 0
            while let k = j, depth <= nodes.count {
                if k != i, nodes[k]["clip"] as? Bool == true, !out.contains(k) { out.append(k) }
                if let m = index(nodes[k]["mask"]), m != i, !out.contains(m) { out.append(m) }
                j = index(object(nodes[k]["rig"])["parent"]); depth += 1
            }
            return out.reversed()
        }
        for (id, a) in object(scene.document["assets"]) {
            guard let text = object(a)["data"] as? String, let data = Data(base64Encoded: text), let source = CGImageSourceCreateWithData(data as CFData, nil) else { continue }
            images[id] = CGImageSourceCreateImageAtIndex(source, 0, nil)
        }
        for f in scene.document["fonts"] as? [Object] ?? [] {
            guard let family = f["family"] as? String, let text = f["data"] as? String, let data = Data(base64Encoded: text), let font = CTFontManagerCreateFontDescriptorFromData(data as CFData) else { continue }
            fonts[family, default: []].append((number(f["weight"], 400), font))
        }
    }

    // ---- the whole board ---------------------------------------------------------

    func paint(_ c: CGContext, scale: CGFloat) {
        c.setFillColor(hex(object(scene.document["board"])["background"], clear))
        c.fill(CGRect(origin: .zero, size: scene.size))
        let live = (0..<scene.nodeCount).map(scene.node)
        for i in nodes.indices { one(c, i, live, scale, behind: false) }
    }

    private func one(_ c: CGContext, _ i: Int, _ live: [TeqliNode], _ scale: CGFloat, behind: Bool) {
        guard live[i].opacity > 0, types[i] != "group", !hidden.contains(i) else { return }
        let v = live[i], look = looks[i], blend = Self.blends[look["blend"] as? String ?? ""], letters = clippers[i].filter { types[$0] == "text" }
        c.saveGState()
        for j in clippers[i] where !letters.contains(j) {
            var t = live[j].transform
            if let p = shape(j).copy(using: &t) { c.addPath(p); c.clip(using: looks[j]["evenOdd"] as? Bool == true && types[j] == "path" ? .evenOdd : .winding) }
        }
        // Frosted glass: what is behind, blurred, inside its shape. Glass behind glass is drawn plain.
        let soft = behind ? 0 : clamp(number(look["backBlur"]), 0, 100)
        if soft > 0 { frost(c, i, live, scale, soft) }
        let layer = v.opacity < 1 || blend != nil || !letters.isEmpty
        if layer { c.setAlpha(v.opacity); c.setBlendMode(blend ?? .normal); c.beginTransparencyLayer(auxiliaryInfo: nil); c.setAlpha(1); c.setBlendMode(.normal) }
        c.saveGState()
        c.concatenate(v.transform)
        paintWithEffects(c, i, v, scale)
        c.restoreGState()
        // Letters have no outline to clip to, so what is outside them is taken away instead.
        for j in letters {
            c.saveGState(); c.setBlendMode(.destinationIn); c.beginTransparencyLayer(auxiliaryInfo: nil); c.setBlendMode(.normal); c.concatenate(live[j].transform)
            text(c, looks[j], box(looks[j]), hex(nil))
            c.endTransparencyLayer(); c.restoreGState()
        }
        if layer { c.endTransparencyLayer() }
        c.restoreGState()
    }

    /// Everything before node i, drawn small, blurred, and shown inside its shape. Small is soft anyway.
    private func frost(_ c: CGContext, _ i: Int, _ live: [TeqliNode], _ scale: CGFloat, _ soft: CGFloat) {
        let size = scene.size, k = min(scale, max(3 / soft, 0.08)), w = Int((size.width * k).rounded(.up)), h = Int((size.height * k).rounded(.up))
        guard w > 0, h > 0, let under = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return }
        under.translateBy(x: 0, y: CGFloat(h)); under.scaleBy(x: k, y: -k)
        under.setFillColor(hex(object(scene.document["board"])["background"], clear))
        under.fill(CGRect(origin: .zero, size: size))
        for j in 0..<i { one(under, j, live, k, behind: true) }
        guard let drawn = under.makeImage() else { return }
        let all = CGRect(x: 0, y: 0, width: w, height: h)
        let out = CIImage(cgImage: drawn, options: [.colorSpace: NSNull()]).clampedToExtent().applyingGaussianBlur(sigma: Double(soft * k)).cropped(to: all)
        guard let image = Self.filters.createCGImage(out, from: all, format: .RGBA8, colorSpace: sRGB) else { return }
        var t = live[i].transform
        guard let p = shape(i).copy(using: &t) else { return }
        c.saveGState(); c.addPath(p); c.clip(); c.setAlpha(live[i].opacity)
        draw(c, image, CGRect(x: 0, y: 0, width: CGFloat(w) / k, height: CGFloat(h) / k))
        c.restoreGState()
    }

    private static let blends: [String: CGBlendMode] = [
        "multiply": .multiply, "screen": .screen, "overlay": .overlay, "darken": .darken, "lighten": .lighten, "color-dodge": .colorDodge, "color-burn": .colorBurn,
        "hard-light": .hardLight, "soft-light": .softLight, "difference": .difference, "exclusion": .exclusion, "hue": .hue, "saturation": .saturation, "color": .color, "luminosity": .luminosity,
    ]

    // ---- shadow, blur and colours ---------------------------------------------------

    /// Blurred things are drawn once and kept, until one of their colours changes.
    private func paintWithEffects(_ c: CGContext, _ i: Int, _ v: TeqliNode, _ scale: CGFloat) {
        let look = looks[i], blur = clamp(number(look["blur"]), 0, 200), matrix = adjustMatrix(look["adjust"])
        // The other shadows, the first of them on top. `spread` grows what casts it, or shrinks it.
        for (n, s) in list(look["shadows"]).enumerated().reversed() where s["inner"] as? Bool != true {
            let soft = clamp(number(s["blur"]), 0, 200), grow = outlined.contains(types[i]) ? number(s["spread"]) : 0, id = "\(i) \(n)", key = v.colors + [Float(scale), words(i), Float(v.write)]
            if more[id]?.key != key {
                let ink = hex(s["color"], CGColor(colorSpace: sRGB, components: [0, 0, 0, 0.4])!)
                more[id] = filtered(i, v, scale, room: (blur + soft) * 3 + abs(grow), key: key, paint: { c in
                    self.node(c, i, v)
                    guard grow != 0 else { return }
                    if grow < 0 { c.setBlendMode(.clear) }
                    c.setStrokeColor(hex("#000000")); c.setLineWidth(abs(grow) * 2); c.setLineJoin(.round); c.addPath(self.shape(i)); c.strokePath()
                }) { Self.tinted($0, ink).applyingGaussianBlur(sigma: Double(hypot(soft, blur) * scale)) }
            }
            if let image = more[id]?.image, let b = more[id]?.box { draw(c, image, b.offsetBy(dx: number(s["x"]), dy: number(s["y"]))) }
        }
        if let s = look["shadow"] as? Object {
            let spread = clamp(number(s["blur"]), 0, 200), key = v.colors + [Float(scale), words(i), Float(v.write)]
            if shadows[i]?.key != key {
                let color = hex(s["color"], CGColor(colorSpace: sRGB, components: [0, 0, 0, 0.4])!)
                shadows[i] = filtered(i, v, scale, room: (blur + spread) * 3, key: key) { image in
                    Self.tinted(image, color).applyingGaussianBlur(sigma: Double(hypot(spread, blur) * scale))
                }
            }
            if let image = shadows[i]?.image, let b = shadows[i]?.box { draw(c, image, b.offsetBy(dx: number(s["x"]), dy: number(s["y"]))) }
        }
        guard blur > 0 || matrix != nil else { return node(c, i, v) }
        let key = v.colors + [Float(scale), words(i), Float(v.write)]
        if softened[i]?.key != key {
            softened[i] = filtered(i, v, scale, room: blur * 3, key: key) { image in
                var out = image
                if let m = matrix {
                    func row(_ r: Int) -> CIVector { CIVector(x: m[r * 5], y: m[r * 5 + 1], z: m[r * 5 + 2], w: m[r * 5 + 3]) }
                    out = out.applyingFilter("CIColorMatrix", parameters: ["inputRVector": row(0), "inputGVector": row(1), "inputBVector": row(2), "inputAVector": row(3), "inputBiasVector": CIVector(x: m[4], y: m[9], z: m[14], w: m[19])]).applyingFilter("CIColorClamp")
                }
                return blur > 0 ? out.applyingGaussianBlur(sigma: Double(blur * scale)) : out
            }
        }
        if let image = softened[i]?.image, let b = softened[i]?.box { draw(c, image, b) }
    }

    /// Only its shape is kept: every pixel takes the shadow's colour.
    private static func tinted(_ image: CIImage, _ color: CGColor) -> CIImage {
        let p = color.components ?? [0, 0, 0, 1]
        return image.applyingFilter("CIColorMatrix", parameters: [
            "inputRVector": CIVector(x: 0, y: 0, z: 0, w: p[0]), "inputGVector": CIVector(x: 0, y: 0, z: 0, w: p[1]), "inputBVector": CIVector(x: 0, y: 0, z: 0, w: p[2]), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: p[3]),
        ])
    }

    private func filtered(_ i: Int, _ v: TeqliNode, _ scale: CGFloat, room: CGFloat, key: [Float], paint: ((CGContext) -> Void)? = nil, _ change: (CIImage) -> CIImage) -> (key: [Float], image: CGImage?, box: CGRect) {
        let look = looks[i]
        let edge = room + (list(look["strokes"]).map { number($0["width"]) } + [number(look["strokeWidth"])]).max()! * 2 + number(look["textStrokeWidth"]) * 2 + (look["text"] is String ? number(look["fontSize"], 16) * 2 : 0) + 2
        let b = box(look).insetBy(dx: -edge, dy: -edge), k = min(scale, 4096 / max(b.width, b.height, 1)), w = Int((b.width * k).rounded(.up)), h = Int((b.height * k).rounded(.up))
        guard w > 0, h > 0, let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return (key, nil, b) }
        c.translateBy(x: 0, y: CGFloat(h)); c.scaleBy(x: k, y: -k); c.translateBy(x: -b.minX, y: -b.minY)
        if let paint { paint(c) } else { node(c, i, v) }
        guard let drawn = c.makeImage() else { return (key, nil, b) }
        let out = change(CIImage(cgImage: drawn, options: [.colorSpace: NSNull()])), all = CGRect(x: 0, y: 0, width: w, height: h)
        return (key, Self.filters.createCGImage(out, from: all, format: .RGBA8, colorSpace: sRGB), CGRect(x: b.minX, y: b.minY, width: CGFloat(w) / k, height: CGFloat(h) / k))
    }

    /// Core Graphics draws pictures upwards.
    private func draw(_ c: CGContext, _ image: CGImage, _ r: CGRect) {
        c.saveGState(); c.translateBy(x: r.minX, y: r.maxY); c.scaleBy(x: 1, y: -1); c.interpolationQuality = .high
        c.draw(image, in: CGRect(origin: .zero, size: r.size)); c.restoreGState()
    }

    /// Works it out the way `adjustMatrix` in bindings/web/player.js does. Rows for R, G, B and A.
    private func adjustMatrix(_ value: Any?) -> [CGFloat]? {
        guard let a = value as? Object else { return nil }
        func v(_ key: String, _ far: CGFloat = 1) -> CGFloat { clamp(number(a[key]), -far, far) }
        let none: [CGFloat] = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0]
        var m = none
        func then(_ n: [CGFloat]) {
            var out = [CGFloat]()
            for r in 0..<4 { for c in 0..<5 { var t = c == 4 ? n[r * 5 + 4] : 0; for i in 0..<4 { t += n[r * 5 + i] * m[i * 5 + c] }; out.append(t) } }
            m = out
        }
        func gain(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ o: CGFloat = 0) { then([r, 0, 0, 0, o, 0, g, 0, 0, o, 0, 0, b, 0, o, 0, 0, 0, 1, 0]) }
        func spin(_ c: CGFloat, _ s: CGFloat, _ k: CGFloat) {
            let ck = c * k
            then([0.213 + ck * 0.787 - s * 0.213, 0.715 - ck * 0.715 - s * 0.715, 0.072 - ck * 0.072 + s * 0.928, 0, 0]
                + [0.213 - ck * 0.213 + s * 0.143, 0.715 + ck * 0.285 + s * 0.14, 0.072 - ck * 0.072 - s * 0.283, 0, 0]
                + [0.213 - ck * 0.213 - s * 0.787, 0.715 - ck * 0.715 + s * 0.715, 0.072 + ck * 0.928 + s * 0.072, 0, 0] + [0, 0, 0, 1, 0])
        }
        if v("exposure") != 0 { let k = pow(2, v("exposure")); gain(k, k, k) }
        if v("brightness") != 0 { gain(1, 1, 1, v("brightness") * 0.5) }
        if v("contrast") != 0 { let c = v("contrast"), k = c < 0 ? 1 + c : 1 + c * 2; gain(k, k, k, (1 - k) / 2) }
        if v("warmth") != 0 { gain(1 + v("warmth") * 0.2, 1, 1 - v("warmth") * 0.2) }
        if v("saturation") != 0 { spin(1, 0, 1 + v("saturation")) }
        if v("hue", 180) != 0 { let t = v("hue", 180) * .pi / 180; spin(cos(t), sin(t), 1) }
        if let two = a["duotone"] as? [Any], two.count == 2, let d = hex(two[0]).components, let l = hex(two[1], CGColor(colorSpace: sRGB, components: [1, 1, 1, 1])!).components {
            var rows = [CGFloat]()
            for i in 0..<3 { let far: CGFloat = l[i] - d[i]; rows += [0.213 * far, 0.715 * far, 0.072 * far, 0, d[i]] }
            then(rows + [0, 0, 0, 1, 0])
        }
        return zip(m, none).allSatisfy { abs($0 - $1) < 1e-6 } ? nil : m
    }

    // ---- one node --------------------------------------------------------------------

    private func box(_ look: Object) -> CGRect {
        let w = max(0, number(look["width"])), h = max(0, number(look["height"]))
        return CGRect(x: -w / 2, y: -h / 2, width: w, height: h)
    }
    private let outlined: Set = ["rect", "ellipse", "path", "frame", "image"]
    private func list(_ v: Any?) -> [Object] { ((v as? [Any]) ?? []).prefix(12).compactMap { $0 as? Object } }
    /// Each corner's radius, clockwise from the top left, made to fit the way CSS does it.
    private func corners(_ look: Object, _ r: CGRect) -> [CGFloat] {
        guard let own = look["corners"] as? [Any], own.count == 4 else { return Array(repeating: clamp(number(look["cornerRadius"]), 0, min(r.width, r.height) / 2), count: 4) }
        let c = own.map { max(0, number($0)) }
        func fit(_ long: CGFloat, _ a: CGFloat, _ b: CGFloat) -> CGFloat { a + b > 0 ? long / (a + b) : 1 }
        let k = min(1, fit(r.width, c[0], c[1]), fit(r.height, c[1], c[2]), fit(r.width, c[2], c[3]), fit(r.height, c[3], c[0]))
        return c.map { $0 * k }
    }
    private func rounded(_ r: CGRect, _ c: [CGFloat]) -> CGPath {
        if c.allSatisfy({ $0 == c[0] }) { let k = max(0, min(c[0], min(r.width, r.height) / 2)); return CGPath(roundedRect: r, cornerWidth: k, cornerHeight: k, transform: nil) }
        let p = CGMutablePath(), at = [CGPoint(x: r.minX, y: r.minY), CGPoint(x: r.maxX, y: r.minY), CGPoint(x: r.maxX, y: r.maxY), CGPoint(x: r.minX, y: r.maxY)]
        p.move(to: CGPoint(x: r.minX + c[0], y: r.minY))
        for j in [1, 2, 3, 0] { p.addArc(tangent1End: at[j], tangent2End: at[(j + 1) % 4], radius: c[j]) }
        p.closeSubpath()
        return p
    }
    private func shape(_ i: Int) -> CGPath {
        let r = box(looks[i])
        switch types[i] {
        case "ellipse": return CGPath(ellipseIn: r, transform: nil)
        case "path": return outline(looks[i]["path"])
        default:
            return rounded(r, corners(looks[i], r))
        }
    }
    private func outline(_ v: Any?) -> CGPath {
        let d = v as? String ?? ""
        if let p = outlines[d] { return p }
        let p = parsePath(d)
        outlines[d] = p
        return p
    }

    private func node(_ c: CGContext, _ i: Int, _ v: TeqliNode) {
        let look = looks[i], r = box(look), even = types[i] == "path" && look["evenOdd"] as? Bool == true
        /// Half over the edge, or all of it inside or outside. Boxes and ovals move the line itself; a drawn shape is cut.
        func pen(_ width: CGFloat, _ color: CGColor, _ side: String?, plain: Bool) {
            guard width > 0, color.alpha > 0 else { return }
            var path = shape(i), wide = width
            c.saveGState(); defer { c.restoreGState() }
            if side == "inside" || side == "outside" {
                if types[i] == "path" {
                    wide *= 2
                    if side == "outside" { c.addRect(r.insetBy(dx: -wide - 8, dy: -wide - 8)) }
                    c.addPath(path); c.clip(using: even || side == "outside" ? .evenOdd : .winding)
                } else {
                    let by = side == "inside" ? -min(width, r.width, r.height) / 2 : width / 2, to = r.insetBy(dx: -by, dy: -by)
                    path = types[i] == "ellipse" ? CGPath(ellipseIn: to, transform: nil) : rounded(to, corners(look, r).map { $0 > 0 ? max(0, $0 + by) : 0 })
                }
            }
            c.setLineWidth(wide); c.setStrokeColor(color); c.setMiterLimit(4)
            if plain { c.addPath(path); return c.strokePath() }
            c.setLineCap(["round": .round, "square": .square][look["cap"] as? String ?? ""] ?? .butt)
            c.setLineJoin(["round": .round, "bevel": .bevel][look["join"] as? String ?? ""] ?? .miter)
            var dash = (look["dash"] as? [Any] ?? []).prefix(8).map { max(0, number($0)) }
            if dash.count % 2 == 1 { dash += dash }
            if dash.reduce(0, +) >= 0.5 { c.setLineDash(phase: 0, lengths: dash) }
            c.addPath(path); c.strokePath(); c.setLineDash(phase: 0, lengths: [])
        }
        /// More fills, then shadows inside, then the outlines.
        func layers() {
            let p = shape(i)
            for f in list(look["fills"]) {
                var with = look; with["gradient"] = f["gradient"]
                c.saveGState(); c.setAlpha(clamp(number(f["opacity"], 1), 0, 1)); c.beginTransparencyLayer(auxiliaryInfo: nil)
                if !gradient(c, with, p, even) { c.setFillColor(hex(f["color"], clear)); c.addPath(p); c.fillPath(using: even ? .evenOdd : .winding) }
                c.endTransparencyLayer(); c.restoreGState()
            }
            for (n, s) in list(look["shadows"]).enumerated() where s["inner"] as? Bool == true {
                let scale = max(0.1, min(4, hypot(c.ctm.a, c.ctm.b))), soft = clamp(number(s["blur"]), 0, 200), grow = max(0, number(s["spread"])), x = number(s["x"]), y = number(s["y"]), id = "in \(i) \(n)", key = [Float(scale)]
                if more[id]?.key != key {
                    let ink = hex(s["color"], CGColor(colorSpace: sRGB, components: [0, 0, 0, 0.4])!)
                    more[id] = filtered(i, v, scale, room: soft * 3 + grow + abs(x) + abs(y) + 8, key: key, paint: { b in
                        b.setFillColor(ink); b.fill(r.insetBy(dx: -4000, dy: -4000)); b.translateBy(x: x, y: y)
                        b.setBlendMode(.clear); b.addPath(p); b.fillPath(using: even ? .evenOdd : .winding)
                        if grow > 0 { b.setBlendMode(.copy); b.setStrokeColor(ink); b.setLineWidth(grow * 2); b.addPath(p); b.strokePath() }
                    }) { soft > 0 ? $0.applyingGaussianBlur(sigma: Double(soft * scale)) : $0 }
                }
                if let image = more[id]?.image, let b = more[id]?.box { c.saveGState(); c.addPath(p); c.clip(using: even ? .evenOdd : .winding); draw(c, image, b); c.restoreGState() }
            }
            pen(number(look["strokeWidth"]), v.stroke, look["strokeAlign"] as? String, plain: false)
            for s in list(look["strokes"]) { pen(number(s["width"]), hex(s["color"], clear), s["align"] as? String, plain: true) }
        }
        switch types[i] {
        case "rect", "ellipse", "path", "frame":
            let p = shape(i)
            if !gradient(c, look, p, even), v.fill.alpha > 0 { c.setFillColor(v.fill); c.addPath(p); c.fillPath(using: even ? .evenOdd : .winding) }
            layers()
        case "image":
            let p = shape(i)
            if let image = (look["image"] as? String).flatMap({ images[$0] }) {
                c.saveGState(); c.addPath(p); c.clip()
                c.scaleBy(x: look["flipX"] as? Bool == true ? -1 : 1, y: look["flipY"] as? Bool == true ? -1 : 1)
                draw(c, image, imageBox(look, r, CGFloat(image.width), CGFloat(image.height)))
                c.restoreGState()
            } else { c.setFillColor(hex("#DFE4EA")); c.addPath(p); c.fillPath() }
            layers()
        case "teqon": icon(c, object(look["icon"]), r, v)
        default: break
        }
        guard let w = scene.form.words(i) else { return text(c, look, r, v.textColor, written: v.write) }
        var said = look
        said["text"] = w.text
        c.saveGState()
        if w.field || w.text != look["text"] as? String {
            let lines = w.field ? fitting(w.text, look, long: w.long) : w.text.components(separatedBy: "\n")
            said["lines"] = lines
            if w.long { c.translateBy(x: 0, y: (CGFloat(lines.count) * max(1, number(look["fontSize"], 16)) * number(look["lineHeight"], 1.25) - r.height) / 2) }
        }
        text(c, said, r, w.color.map { hex($0, v.textColor) } ?? v.textColor, written: v.write)
        c.restoreGState()
    }
    /// A number that changes when the words do, for what is kept.
    private func words(_ i: Int) -> Float { Float((scene.form.words(i)?.hashValue ?? 0) & 0xFFFFF) }
    /// What of a typed text fits in its box, as a field would show it.
    private func fitting(_ text: String, _ look: Object, long: Bool) -> [String] {
        let size = max(1, number(look["fontSize"], 16)), face = font(look, size), width = number(look["width"])
        let set = CTTypesetterCreateWithAttributedString(NSAttributedString(string: text, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): face]))
        let all = text as NSString
        if !long { return [all.substring(to: max(min(1, all.length), CTTypesetterSuggestClusterBreak(set, 0, Double(width))))] }
        var lines = [String](), at = 0
        let most = max(1, Int(number(look["height"]) / (size * number(look["lineHeight"], 1.25))))
        while at < all.length, lines.count < most {
            let n = max(1, CTTypesetterSuggestLineBreak(set, at, Double(width)))
            lines.append(all.substring(with: NSRange(location: at, length: n)).trimmingCharacters(in: .newlines)); at += n
        }
        return lines
    }

    private func gradient(_ c: CGContext, _ look: Object, _ path: CGPath, _ even: Bool) -> Bool {
        guard let g = look["gradient"] as? Object, let all = g["stops"] as? [Object], all.count > 1 else { return false }
        let stops = all.map { (clamp(number($0["at"]), 0, 1), hex($0["color"], clear)) }.sorted { $0.0 < $1.0 }
        guard let ramp = CGGradient(colorsSpace: sRGB, colors: stops.map(\.1) as CFArray, locations: stops.map(\.0)) else { return false }
        let w = number(look["width"]), h = number(look["height"]), a = number(g["angle"]) * .pi / 180
        c.saveGState(); c.addPath(path); c.clip(using: even ? .evenOdd : .winding)
        let on: CGGradientDrawingOptions = [.drawsBeforeStartLocation, .drawsAfterEndLocation]
        switch g["type"] as? String {
        case "radial":
            c.scaleBy(x: w == 0 ? 1 : w / 2, y: h == 0 ? 1 : h / 2)
            c.drawRadialGradient(ramp, startCenter: .zero, startRadius: 0, endCenter: .zero, endRadius: 1, options: on)
        case "angular":
            // Thin slices: Core Graphics only has a turning gradient on the newest systems.
            let far = hypot(w, h), n = 180
            for s in 0..<n {
                let t = CGFloat(s) / CGFloat(n), a0 = a + t * 2 * .pi, a1 = a0 + 2 * .pi / CGFloat(n) + 0.012
                c.setFillColor(mix(stops, t + 0.5 / CGFloat(n)))
                c.move(to: .zero); c.addLine(to: CGPoint(x: cos(a0) * far, y: sin(a0) * far)); c.addLine(to: CGPoint(x: cos(a1) * far, y: sin(a1) * far)); c.fillPath()
            }
        default:
            let r = (abs(w * cos(a)) + abs(h * sin(a))) / 2, p = CGPoint(x: cos(a) * r, y: sin(a) * r)
            c.drawLinearGradient(ramp, start: CGPoint(x: -p.x, y: -p.y), end: p, options: on)
        }
        c.restoreGState()
        return true
    }
    private func mix(_ stops: [(CGFloat, CGColor)], _ t: CGFloat) -> CGColor {
        guard let i = stops.firstIndex(where: { $0.0 >= t }) else { return stops.last!.1 }
        guard i > 0, let a = stops[i - 1].1.components, let b = stops[i].1.components else { return stops[0].1 }
        let gap = stops[i].0 - stops[i - 1].0, k = gap == 0 ? 1 : (t - stops[i - 1].0) / gap
        return CGColor(colorSpace: sRGB, components: (0..<4).map { a[$0] + (b[$0] - a[$0]) * k })!
    }

    /// Where the whole picture goes, before its shape cuts it. `focus` says which part a crop keeps.
    private func imageBox(_ look: Object, _ r: CGRect, _ w: CGFloat, _ h: CGFloat) -> CGRect {
        let fit = look["fit"] as? String
        if fit == "fill" { return r }
        let cover = fit != "contain", k = cover ? max(r.width / w, r.height / h) * max(1, number(look["imageZoom"], 1)) : min(r.width / w, r.height / h)
        let focus = look["focus"] as? [Any], at = cover && focus?.count == 2 ? focus!.map { clamp(number($0, 0.5), 0, 1) } : [0.5, 0.5]
        return CGRect(x: r.minX + (r.width - w * k) * at[0], y: r.minY + (r.height - h * k) * at[1], width: w * k, height: h * k)
    }

    private func icon(_ c: CGContext, _ icon: Object, _ r: CGRect, _ v: TeqliNode) {
        let b = (icon["box"] as? [Any] ?? []).map { number($0) }
        guard b.count == 4, b[2] > 0, b[3] > 0, let layers = icon["layers"] as? [Object] else { return }
        func role(_ x: Any?) -> CGColor { x as? String == "primary" ? v.fill : x as? String == "secondary" ? v.stroke : hex(x, clear) }
        c.saveGState()
        c.scaleBy(x: r.width / b[2], y: r.height / b[3]); c.translateBy(x: -(b[0] + b[2] / 2), y: -(b[1] + b[3] / 2))
        for l in layers {
            let p = outline(l["path"]), opacity = clamp(number(l["opacity"], 1), 0, 1), fill = role(l["fill"]), stroke = role(l["stroke"]), cuts = l["cut"] as? [Object] ?? [], sharp = l["sharp"] as? Bool == true
            let layer = opacity < 1 || !cuts.isEmpty
            c.saveGState()
            // Fill and stroke fade together, so where they overlap doesn't show.
            if layer { c.setAlpha(opacity); c.beginTransparencyLayer(auxiliaryInfo: nil); c.setAlpha(1) }
            if fill.alpha > 0 { c.setFillColor(fill); c.addPath(p); c.fillPath(using: l["evenOdd"] as? Bool == true ? .evenOdd : .winding) }
            if stroke.alpha > 0, number(l["strokeWidth"]) > 0 {
                c.setStrokeColor(stroke); c.setLineWidth(number(l["strokeWidth"])); c.setLineCap(sharp ? .square : .round); c.setLineJoin(sharp ? .miter : .round)
                c.addPath(p); c.strokePath()
            }
            for cut in cuts {
                c.setBlendMode(.destinationOut); c.setFillColor(hex(nil)); c.setStrokeColor(hex(nil))
                if cut["fill"] as? Bool != false { c.addPath(outline(cut["path"])); c.fillPath() }
                if number(cut["width"]) > 0 { c.setLineWidth(number(cut["width"])); c.setLineCap(.round); c.setLineJoin(.round); c.addPath(outline(cut["path"])); c.strokePath() }
                c.setBlendMode(.normal)
            }
            if layer { c.endTransparencyLayer() }
            c.restoreGState()
        }
        c.restoreGState()
    }

    // ---- text -------------------------------------------------------------------------

    func font(_ look: Object, _ size: CGFloat) -> CTFont {
        let weight = clamp(number(look["fontWeight"], 400), 100, 900)
        if let own = (look["font"] as? String).flatMap({ fonts[$0] })?.min(by: { abs($0.weight - weight) < abs($1.weight - weight) }) { return CTFontCreateWithFontDescriptor(own.font, size, nil) }
        let w: CGFloat = [100: -0.8, 200: -0.6, 300: -0.4, 400: 0, 500: 0.23, 600: 0.3, 700: 0.4, 800: 0.56, 900: 0.62][Int((weight / 100).rounded()) * 100] ?? 0
        #if canImport(UIKit)
        return UIFont.systemFont(ofSize: size, weight: UIFont.Weight(w)) as CTFont
        #else
        return NSFont.systemFont(ofSize: size, weight: NSFont.Weight(w)) as CTFont
        #endif
    }

    private func text(_ c: CGContext, _ look: Object, _ r: CGRect, _ color: CGColor, written: CGFloat = 1) {
        guard let all = look["text"] as? String, !all.isEmpty, color.alpha > 0 else { return }
        let broken = (look["lines"] as? [Any])?.compactMap { $0 as? String } ?? [], lines = broken.isEmpty ? all.components(separatedBy: "\n") : broken
        let size = max(1, number(look["fontSize"], 16)), gap = size * number(look["lineHeight"], 1.25), space = number(look["letterSpacing"])
        let face = font(look, size), edge = look["textStroke"] is String ? number(look["textStrokeWidth"], 1) : 0
        func line(_ s: String) -> (CTLine, CGFloat) {
            var a: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): face, NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String): true]
            if space != 0 { a[NSAttributedString.Key(kCTKernAttributeName as String)] = space }
            let l = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: a))
            return (l, CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil)))
        }
        func put(_ l: CTLine, _ x: CGFloat, _ y: CGFloat) {
            c.saveGState(); c.translateBy(x: x, y: y); c.scaleBy(x: 1, y: -1); c.textMatrix = .identity
            if edge > 0 { c.setTextDrawingMode(.stroke); c.setLineWidth(edge * 2); c.setLineJoin(.round); c.setStrokeColor(hex(look["textStroke"])); c.setFillColor(hex(look["textStroke"])); c.textPosition = .zero; CTLineDraw(l, c) }
            c.setTextDrawingMode(.fill); c.setFillColor(color); c.setStrokeColor(color); c.textPosition = .zero; CTLineDraw(l, c)
            c.restoreGState()
        }
        let along = look["textPath"] as? String ?? ""
        if let track = along.isEmpty ? curve(look, size) : Track(outline(along)) {
            let joined = lines.joined(separator: " "), (whole, width) = line(joined), cut = written < 1 ? Writing.cuts([joined], Double(written), look["writeBy"] as? String)[0] : joined.utf16.count
            let side = along.isEmpty ? nil : look["align"] as? String, start = side == "left" ? 0 : side == "right" ? track.length - width : (track.length - width) / 2
            // Each letter is placed by where it falls in the whole line, so kerning and direction are kept.
            var at = 0
            for g in joined {
                let n = g.utf16.count, a = CTLineGetOffsetForStringIndex(whole, at, nil), b = CTLineGetOffsetForStringIndex(whole, at + n, nil)
                at += n
                guard g != " ", at <= cut, let p = track.at(start + (a + b) / 2) else { continue }
                let (one, w) = line(String(g))
                c.saveGState(); c.translateBy(x: p.point.x, y: p.point.y); c.rotate(by: p.angle); put(one, -(w - space) / 2, 0); c.restoreGState()
            }
            return
        }
        /// Lines in pieces with looks of their own, if they are still the words the lines hold.
        let styled = (look["pieces"] as? [[Object]]).flatMap { p in p.count == lines.count && zip(p, lines).allSatisfy { l, s in l.map { $0["text"] as? String ?? "" }.joined() == s } ? p : nil }
        func dressed(_ all: [Object], edges: Bool) -> (line: CTLine, width: CGFloat, marks: [(CGFloat, CGFloat, CGFloat, CGColor)]) {
            let whole = NSMutableAttributedString()
            for p in all {
                let own = look.merging(p) { _, b in b }, px = max(1, number(own["fontSize"], 16))
                var a: [NSAttributedString.Key: Any] = [NSAttributedString.Key(kCTFontAttributeName as String): font(own, px)]
                if !edges { a[NSAttributedString.Key(kCTForegroundColorAttributeName as String)] = hex(p["textColor"], color) } else { a[NSAttributedString.Key(kCTForegroundColorFromContextAttributeName as String)] = true }
                if space != 0 { a[NSAttributedString.Key(kCTKernAttributeName as String)] = space }
                whole.append(NSAttributedString(string: p["text"] as? String ?? "", attributes: a))
            }
            let l = CTLineCreateWithAttributedString(whole)
            // Core Text has no line through words, so both lines are drawn here: from, to, height, colour.
            var marks: [(CGFloat, CGFloat, CGFloat, CGColor)] = [], at = 0
            for p in all {
                let n = (p["text"] as? String ?? "").utf16.count, a = CTLineGetOffsetForStringIndex(l, at, nil), b = CTLineGetOffsetForStringIndex(l, at + n, nil), px = max(1, number(p["fontSize"], size)), ink = hex(p["textColor"], color)
                at += n
                if p["underline"] as? Bool == true { marks.append((min(a, b), max(a, b), px * 0.12, ink)) }
                if p["strike"] as? Bool == true { marks.append((min(a, b), max(a, b), -px * 0.28, ink)) }
            }
            return (l, CGFloat(CTLineGetTypographicBounds(l, nil, nil, nil)), marks)
        }
        // Words still to be written are left out where they will be, so the lines never move.
        let cuts = written < 1 ? Writing.cuts(lines, Double(written), look["writeBy"] as? String) : nil
        if let styled {
            for (i, all) in styled.enumerated() {
                let y = (CGFloat(i) - CGFloat(lines.count - 1) / 2) * gap + size * 0.35, side = look["align"] as? String
                // A piece with `x` starts there, like the words after a bullet.
                var chunks = [[Object]]()
                for p in all { if chunks.isEmpty || p["x"] != nil { chunks.append([p]) } else { chunks[chunks.count - 1].append(p) } }
                var from = 0
                for chunk in chunks {
                    let n = chunk.reduce(0) { $0 + ($1["text"] as? String ?? "").utf16.count }, cut = (cuts?[i] ?? Int.max / 2) - from
                    from += n
                    guard cut > 0, n > 0 else { continue }
                    let (l, width, marks) = dressed(chunk, edges: false), x = chunk[0]["x"].map { r.minX + number($0) } ?? (side == "left" ? r.minX : side == "right" ? r.maxX - width : -width / 2)
                    c.saveGState()
                    if cut < n {
                        let a = CTLineGetOffsetForStringIndex(l, 0, nil), b = CTLineGetOffsetForStringIndex(l, cut, nil), left = a <= b ? x + a - size : x + b, right = a <= b ? x + b : x + a + size
                        c.clip(to: CGRect(x: left, y: y - size * 2, width: right - left, height: size * 3))
                    }
                    c.translateBy(x: x, y: y); c.scaleBy(x: 1, y: -1); c.textMatrix = .identity
                    if edge > 0 { let e = hex(look["textStroke"]); c.setTextDrawingMode(.stroke); c.setLineWidth(edge * 2); c.setLineJoin(.round); c.setStrokeColor(e); c.setFillColor(e); c.textPosition = .zero; CTLineDraw(dressed(chunk, edges: true).line, c) }
                    c.setTextDrawingMode(.fill); c.setFillColor(color); c.setStrokeColor(color); c.textPosition = .zero; CTLineDraw(l, c)
                    for m in marks { c.setFillColor(m.3); c.fill(CGRect(x: m.0, y: -m.2 - size * 0.03, width: m.1 - m.0, height: size * 0.06)) }
                    c.restoreGState()
                }
            }
            return
        }
        for (i, s) in lines.enumerated() {
            let (l, width) = line(s), y = (CGFloat(i) - CGFloat(lines.count - 1) / 2) * gap + size * 0.35
            let side = look["align"] as? String, x = side == "left" ? r.minX : side == "right" ? r.maxX - width : -width / 2
            let cut = cuts?[i] ?? s.utf16.count
            if cut <= 0 { continue }
            if cut >= s.utf16.count { put(l, x, y); continue }
            // Between where the line starts and where the cut falls: left to right or right to left alike.
            let a = CTLineGetOffsetForStringIndex(l, 0, nil), b = CTLineGetOffsetForStringIndex(l, cut, nil)
            let from = a <= b ? x + a - size : x + b, to = a <= b ? x + b : x + a + size
            c.saveGState(); c.clip(to: CGRect(x: from, y: y - size * 2, width: to - from, height: size * 3)); put(l, x, y); c.restoreGState()
        }
    }

    /// The line bent text sits on. Matches `curvePath` in bindings/web/player.js.
    private func curve(_ look: Object, _ size: CGFloat) -> Track? {
        let deg = clamp(number(look["curve"]), -360, 360)
        guard deg != 0 else { return nil }
        let turn = abs(deg) * .pi / 180, r = max(1, number(look["width"])) / turn, up: CGFloat = deg > 0 ? 1 : -1
        let cy = size * 0.35 - up * r * (1 - cos(min(turn, .pi * 2) / 2)) / 2 + up * r, half = min(.pi, turn / 2 + size * 2 / r)
        return Track((0...120).map { i in let t = -half + half * 2 * CGFloat(i) / 120; return CGPoint(x: sin(t) * r, y: cy - up * cos(t) * r) })
    }
}

/// An outline as short straight steps, to find the place and direction at any distance along it.
struct Track {
    private var points = [CGPoint](), far = [CGFloat]()
    var length: CGFloat { far.last ?? 0 }
    init?(_ p: [CGPoint]) {
        guard p.count > 1 else { return nil }
        points = p; far = [0]
        for i in 1..<p.count { far.append(far[i - 1] + hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)) }
    }
    /// The first part of a path: text stays on one line.
    init?(_ path: CGPath) {
        var out = [CGPoint](), first = CGPoint.zero, parts = 0
        path.applyWithBlock { e in
            let p = e.pointee.points
            switch e.pointee.type {
            case .moveToPoint: parts += 1; if parts == 1 { first = p[0]; out.append(p[0]) }
            case .addLineToPoint: if parts == 1 { out.append(p[0]) }
            case .addCurveToPoint:
                guard parts == 1, let a = out.last else { return }
                for i in 1...24 {
                    let t = CGFloat(i) / 24, u = 1 - t
                    func v(_ k: KeyPath<CGPoint, CGFloat>) -> CGFloat { u * u * u * a[keyPath: k] + 3 * u * u * t * p[0][keyPath: k] + 3 * u * t * t * p[1][keyPath: k] + t * t * t * p[2][keyPath: k] }
                    out.append(CGPoint(x: v(\.x), y: v(\.y)))
                }
            case .closeSubpath: if parts == 1 { out.append(first) }
            default: break
            }
        }
        self.init(out)
    }
    func at(_ d: CGFloat) -> (point: CGPoint, angle: CGFloat)? {
        guard d >= 0, d <= length, let i = far.firstIndex(where: { $0 >= d }) else { return nil }
        let j = max(1, i), a = points[j - 1], b = points[j], gap = far[j] - far[j - 1], k = gap == 0 ? 0 : (d - far[j - 1]) / gap
        return (CGPoint(x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k), atan2(b.y - a.y, b.x - a.x))
    }
}

/// Absolute M, L, C and Z. Anything else ends the outline there.
func parsePath(_ d: String) -> CGPath {
    let path = CGMutablePath(), scanner = Scanner(string: d)
    scanner.charactersToBeSkipped = CharacterSet(charactersIn: " ,\n\t")
    var command: Character = " "
    func numbers(_ n: Int) -> [CGFloat]? {
        var out = [CGFloat]()
        for _ in 0..<n { guard let v = scanner.scanDouble(), v.isFinite else { return nil }; out.append(CGFloat(v)) }
        return out
    }
    while !scanner.isAtEnd {
        let mark = scanner.currentIndex
        if let c = scanner.scanCharacter(), c.isLetter { command = c } else { scanner.currentIndex = mark }
        switch command {
        case "M": guard let v = numbers(2) else { return path }; path.move(to: CGPoint(x: v[0], y: v[1])); command = "L"
        case "L": guard let v = numbers(2), !path.isEmpty else { return path }; path.addLine(to: CGPoint(x: v[0], y: v[1]))
        case "C": guard let v = numbers(6), !path.isEmpty else { return path }; path.addCurve(to: CGPoint(x: v[4], y: v[5]), control1: CGPoint(x: v[0], y: v[1]), control2: CGPoint(x: v[2], y: v[3]))
        case "Z": if !path.isEmpty { path.closeSubpath() }; command = " "
        default: return path
        }
    }
    return path
}
