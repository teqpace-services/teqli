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
    let colors: [Float]

    init(_ f: UnsafePointer<Float>) {
        func v(_ i: Int32) -> CGFloat { CGFloat(f[Int(i)]) }
        (x, y, scaleX, scaleY, rotation) = (v(0), v(1), v(2), v(3), v(4))
        (lookX, lookY, blink, interest, awake, opacity) = (v(5), v(6), v(7), v(8), f[9] != 0, v(10))
        func color(_ i: Int32) -> CGColor { CGColor(colorSpace: sRGB, components: [v(i), v(i + 1), v(i + 2), v(i + 3)])! }
        (fill, stroke, textColor) = (color(11), color(15), color(19))
        colors = (11..<23).map { f[$0] }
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
    let nodes: [Object]
    lazy var drawing = Drawing(self)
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
        guard let h = json.withUnsafeBytes({ teqli_scene_load($0.bindMemory(to: UInt8.self).baseAddress, $0.count) }) else {
            throw TeqliError(reason: Self.text(teqli_last_error_ptr(), teqli_last_error_len()))
        }
        handle = h
        document = doc
        nodes = doc["nodes"] as? [Object] ?? []
        nodeCount = Int(teqli_scene_node_count(h))
    }
    deinit { teqli_scene_free(handle) }

    private static func text(_ p: UnsafePointer<UInt8>?, _ n: Int) -> String { n == 0 ? "" : String(decoding: UnsafeBufferPointer(start: p, count: n), as: UTF8.self) }
    private static func darkened(_ source: Object) -> Object {
        var doc = source, values = [String: Any]()
        for t in source["tokens"] as? [Object] ?? [] { if let id = t["id"] as? String { values[id] = t["dark"] ?? t["value"] } }
        func put(_ to: Any?, _ from: Any?) -> Object {
            var out = object(to)
            for (k, id) in object(from) { if let id = id as? String, let v = values[id] { out[k] = v } }
            return out
        }
        doc["board"] = put(source["board"], object(source["board"])["tokens"])
        doc["nodes"] = (source["nodes"] as? [Object] ?? []).map { n in var n = n; n["look"] = put(n["look"], n["tokens"]); return n }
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
    /// The events waiting since the last call. Rules can send them between presses.
    public func events() -> [String] {
        var out = [String]()
        while case let n = teqli_scene_next_event(handle), n > 0 { out.append(Self.text(teqli_text_ptr(handle), n)) }
        return out
    }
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
