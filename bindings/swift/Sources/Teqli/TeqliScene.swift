// Teqli for Swift: the core's C ABI (bindings/ffi/include/teqli.h), made safe. MIT OR Apache-2.0.
import CoreGraphics
import Foundation
import TeqliCore

/// A `.teq` file the engine wouldn't open, with its reason.
public struct TeqliError: LocalizedError {
    public let reason: String
    public var errorDescription: String? { reason }
}

/// One node's live values, as the core worked them out this frame.
public struct TeqliNode {
    public let x, y, scaleX, scaleY, rotation, lookX, lookY, blink, interest: CGFloat
    public let awake: Bool
    /// Includes the opacity of everything it's attached to.
    public let opacity: CGFloat
    public let fill, stroke, textColor: CGColor
    /// How much of the words show, 0 to 1.
    public let write: CGFloat
    let colors: [Float]

    init(_ f: UnsafePointer<Float>) {
        func v(_ i: Int32) -> CGFloat { CGFloat(f[Int(i)]) }
        (x, y, scaleX, scaleY, rotation) = (v(0), v(1), v(2), v(3), v(4))
        (lookX, lookY, blink, interest, awake, opacity) = (v(5), v(6), v(7), v(8), f[9] != 0, v(10))
        func color(_ i: Int32) -> CGColor { CGColor(colorSpace: sRGB, components: [v(i), v(i + 1), v(i + 2), v(i + 3)])! }
        (fill, stroke, textColor) = (color(11), color(15), color(19))
        colors = (11..<23).map { f[$0] }
        write = min(1, max(0, v(23)))
    }
    var transform: CGAffineTransform {
        CGAffineTransform(translationX: x, y: y).rotated(by: rotation).scaledBy(x: scaleX, y: scaleY)
    }
}

/// A running design. Use it from one thread at a time.
public final class TeqliScene {
    public typealias Object = [String: Any]
    public let document: Object
    public let nodeCount: Int
    public var size: CGSize { let b = object(document["board"]); return CGSize(width: number(b["width"]), height: number(b["height"])) }
    /// What shows: less tall than `size` when the screen scrolls.
    public var shown: CGSize { let b = object(document["board"]), h = number(b["height"]), s = number(b["scroll"]); return CGSize(width: number(b["width"]), height: s > 0 && s < h ? s : h) }
    let nodes: [Object]
    lazy var drawing = Drawing(self)
    private(set) lazy var form = Form(self, cuts: drawing.clippers, masks: drawing.hidden)
    private let handle: OpaquePointer
    private static let stride = Int(teqli_output_stride())

    /// With `dark`, the design's dark colours are used where it has them.
    public init(json: Data, dark: Bool = false) throws {
        var json = json
        var doc = (try? JSONSerialization.jsonObject(with: json)) as? Object ?? [:]
        if dark, doc["tokens"] != nil {
            doc = Self.darkened(doc)
            json = try JSONSerialization.data(withJSONObject: doc)
        }
        if let checked = Self.checking(doc) {
            doc = checked
            json = try JSONSerialization.data(withJSONObject: doc)
        }
        guard let h = json.withUnsafeBytes({ teqli_scene_load($0.bindMemory(to: UInt8.self).baseAddress, $0.count) }) else {
            throw TeqliError(reason: Self.text(teqli_last_error_ptr(), teqli_last_error_len()))
        }
        handle = h
        document = doc
        nodes = doc["nodes"] as? [Object] ?? []
        nodeCount = Int(teqli_scene_node_count(h))
        _ = form // its fields say at once which of them are filled in
    }
    deinit { teqli_scene_free(handle) }

    private static func text(_ p: UnsafePointer<UInt8>?, _ n: Int) -> String { n == 0 ? "" : String(decoding: UnsafeBufferPointer(start: p, count: n), as: UTF8.self) }
    /// Pressing a link with `check` checks the fields: the core runs it as a reaction that tells us. Nil if there are none.
    private static func checking(_ source: Object) -> Object? {
        var doc = source, found = false
        doc["nodes"] = (source["nodes"] as? [Object] ?? []).map { n -> Object in
            guard object(n["link"])["check"] as? Bool == true else { return n }
            var n = n, behavior = object(n["behavior"])
            behavior["rules"] = (behavior["rules"] as? [Any] ?? []) + [["when": ["press": true], "then": [["emit": Form.check]]]]
            (n["behavior"], found) = (behavior, true)
            return n
        }
        return found ? doc : nil
    }
    /// A key is a look property, or "states.<state>.<property>" for the look of one state.
    private static func darkened(_ source: Object) -> Object {
        var doc = source, values = [String: Any]()
        for t in source["tokens"] as? [Object] ?? [] { if let id = t["id"] as? String { values[id] = t["dark"] ?? t["value"] } }
        // The editor follows these itself: what they stand for has no dark version of its own.
        func each(_ from: Any?, _ put: (String, Any) -> Void) {
            for (k, id) in object(from) where !["words", "sides", "ends", "gap"].contains(k) {
                if let id = id as? String, let v = values[id], !(v is Object) || k == "shadow" { put(k, v) }
            }
        }
        var board = object(source["board"])
        each(board["tokens"]) { board[$0] = $1 }
        doc["board"] = board
        doc["nodes"] = (source["nodes"] as? [Object] ?? []).map { n -> Object in
            var n = n, look = object(n["look"]), states = object(n["states"])
            each(n["tokens"]) { k, v in
                if k == "hintColor" {
                    if var field = n["field"] as? Object { field[k] = v; n["field"] = field }
                    return
                }
                guard k.hasPrefix("states."), let dot = k.lastIndex(of: "."), dot > k.index(k.startIndex, offsetBy: 6) else { if !k.hasPrefix("states.") { look[k] = v }; return }
                let name = String(k[k.index(k.startIndex, offsetBy: 7)..<dot])
                if var state = states[name] as? Object { state[String(k[k.index(after: dot)...])] = v; states[name] = state }
            }
            n["look"] = look
            if n["states"] != nil { n["states"] = states }
            return n
        }
        return doc
    }
    private func with<T>(_ s: String, _ body: (UnsafePointer<UInt8>?, Int) -> T) -> T {
        var s = s
        return s.withUTF8 { body($0.baseAddress, $0.count) }
    }

    /// Advance by `dt` seconds. False once everything has settled.
    @discardableResult public func step(_ dt: Double) -> Bool { teqli_scene_step(handle, Float(dt)) != 0 }
    /// Run exactly this many steps of 1/120 second.
    public func advance(steps: Int) { teqli_scene_advance_steps(handle, UInt32(steps)) }
    public func setPointer(_ p: CGPoint, present: Bool = true) { teqli_scene_set_pointer(handle, Float(p.x), Float(p.y), present ? 1 : 0) }
    /// A press. Returns the events it caused, as "nodeId:event".
    public func press(_ p: CGPoint) -> [String] { _ = teqli_scene_pointer_down(handle, Float(p.x), Float(p.y)); return events() }
    /// The press ended. Lets go of what was dragged; call it once for every `press`. Returns the events it caused.
    @discardableResult public func release(_ p: CGPoint) -> [String] { _ = teqli_scene_pointer_up(handle, Float(p.x), Float(p.y)); return events() }
    /// The node a press here would pick up, and the one being dragged now.
    public func draggable(at p: CGPoint) -> Int? { let i = teqli_scene_draggable_at(handle, Float(p.x), Float(p.y)); return i < 0 ? nil : Int(i) }
    public var dragged: Int? { let i = teqli_scene_dragged(handle); return i < 0 ? nil : Int(i) }
    /// Whether a node has faded out, so it can't be pressed.
    public func isHidden(_ i: Int) -> Bool { teqli_scene_node_hidden(handle, UInt32(i)) != 0 }
    /// Told of each buzz (``Feel/buzz``) and sound (``Feel/sound``) the design asks for. ``TeqliView`` makes them.
    public var onFeel: ((String, String) -> Void)?
    /// The events waiting since the last call. Rules can send them between presses.
    public func events() -> [String] {
        var out = [String]()
        while case let n = teqli_scene_next_event(handle), n > 0 {
            let e = Self.text(teqli_text_ptr(handle), n)
            if e.hasSuffix(":" + Form.check) { _ = form.checkAll() }
            // Buzzes and sounds go to the view, not the app.
            else if let cut = e.firstIndex(of: ":"), [Feel.buzz, Feel.sound].contains(String(e[..<cut])) { onFeel?(String(e[..<cut]), String(e[e.index(after: cut)...])) }
            else { out.append(e) }
        }
        out += form.said
        form.said = []
        return out
    }
    /// An input's value now, whether the app or the design set it. Booleans are 0 or 1.
    public func input(_ id: String) -> Double? { let v = with(id) { teqli_scene_get_input(handle, $0, $1) }; return v.isNaN ? nil : v }

    /// What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31".
    public func value(_ id: String) -> String? { form.field(id)?.value }
    /// Put text into a field. False if there is no such field. Sends no event.
    @discardableResult public func setValue(_ id: String, _ text: String) -> Bool {
        guard let f = form.field(id) else { return false }
        form.type(f, f.plain(text), quietly: true)
        return true
    }
    /// What every field holds, by node id.
    public var values: [String: String] { Dictionary(form.fields.map { ($0.id, $0.value) }, uniquingKeysWith: { a, _ in a }) }
    /// Check every field that shows: marks the wrong ones and returns whether all are fine. In a view, the first wrong one gets the focus.
    @discardableResult public func check() -> Bool { form.checkAll() }
    @discardableResult public func setInput(_ id: String, _ value: Double) -> Bool { with(id) { teqli_scene_set_input(handle, $0, $1, value) } != 0 }
    @discardableResult public func setInput(_ id: String, _ value: Bool) -> Bool { setInput(id, value ? 1 : 0) }
    @discardableResult public func play(_ timeline: String) -> Bool { with(timeline) { teqli_scene_play(handle, $0, $1) } != 0 }
    @discardableResult public func stop(_ timeline: String) -> Bool { with(timeline) { teqli_scene_stop(handle, $0, $1) } != 0 }
    @discardableResult public func seek(_ timeline: String, to seconds: Double) -> Bool { with(timeline) { teqli_scene_seek(handle, $0, $1, Float(seconds)) } != 0 }
    public func nodeIndex(_ id: String) -> Int? { let i = with(id) { teqli_scene_node_index(handle, $0, $1) }; return i < 0 ? nil : Int(i) }
    public func node(_ i: Int) -> TeqliNode { TeqliNode(teqli_scene_output(handle) + i * Self.stride) }
    public func state(_ i: Int) -> String { let n = teqli_scene_node_state(handle, UInt32(i)); return Self.text(teqli_text_ptr(handle), n) }

    /// Draw it as it is now. The context is y-down, in board units.
    public func draw(in context: CGContext, scale: CGFloat = 2) { drawing.paint(context, scale: scale) }
}

// ---- reading a document -------------------------------------------------------
// Nothing in a file can be trusted to be the type it should be.

let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
func object(_ v: Any?) -> TeqliScene.Object { v as? TeqliScene.Object ?? [:] }
func number(_ v: Any?, _ or: CGFloat = 0) -> CGFloat {
    guard let n = v as? NSNumber, n.doubleValue.isFinite else { return or }
    return CGFloat(n.doubleValue)
}
func clamp(_ v: CGFloat, _ lo: CGFloat, _ hi: CGFloat) -> CGFloat { min(hi, max(lo, v)) }
/// `#RRGGBB` or `#RRGGBBAA`.
func hex(_ v: Any?, _ or: CGColor = CGColor(colorSpace: sRGB, components: [0, 0, 0, 1])!) -> CGColor {
    guard let s = v as? String, s.first == "#", s.count == 7 || s.count == 9, let n = UInt64(s.dropFirst(), radix: 16) else { return or }
    let w = s.count == 7 ? (n << 8) | 0xFF : n
    return CGColor(colorSpace: sRGB, components: [24, 16, 8, 0].map { CGFloat((w >> $0) & 0xFF) / 255 })!
}
let clear = CGColor(colorSpace: sRGB, components: [0, 0, 0, 0])!
