// <TeqliView>: shows a design, steps it every frame, and stops when everything has settled. MIT OR Apache-2.0.
import SwiftUI

/// Talks to a `TeqliView` from outside it.
public final class TeqliController: ObservableObject {
    /// The running scene, or nil until the file has loaded.
    public private(set) var scene: TeqliScene?
    fileprivate var inputs = [String: Double]()
    fileprivate var waken: () -> Void = {}
    public init() {}
    /// Values set before the file loads are kept for it.
    public func setInput(_ id: String, _ value: Double) { inputs[id] = value; scene?.setInput(id, value); waken() }
    public func setInput(_ id: String, _ value: Bool) { setInput(id, value ? 1 : 0) }
    public func play(_ timeline: String) { scene?.play(timeline); waken() }
    public func stop(_ timeline: String) { scene?.stop(timeline); waken() }
    /// Call after changing the `scene` directly.
    public func wake() { waken() }
    fileprivate func use(_ scene: TeqliScene?, _ waken: @escaping () -> Void) { self.scene = scene; self.waken = waken; for (k, v) in inputs { scene?.setInput(k, v) } }
}

/// ```swift
/// TeqliView("button.teq", controller: teqli) { event in print(event) }   // button.teq.json in the app
/// ```
public struct TeqliView: View {
    private enum Source: Equatable { case file(String, Bundle), data(Data) }
    private let source: Source, controller: TeqliController?, dark: Bool?, onEvent: (String) -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(\.accessibilityReduceMotion) private var calm

    /// A file in the app, named without `.json`. `dark` follows the phone when left out.
    public init(_ name: String, bundle: Bundle = .main, controller: TeqliController? = nil, dark: Bool? = nil, onEvent: @escaping (String) -> Void = { _ in }) {
        (source, self.controller, self.dark, self.onEvent) = (.file(name, bundle), controller, dark, onEvent)
    }
    public init(data: Data, controller: TeqliController? = nil, dark: Bool? = nil, onEvent: @escaping (String) -> Void = { _ in }) {
        (source, self.controller, self.dark, self.onEvent) = (.data(data), controller, dark, onEvent)
    }
    private func read() -> Data? {
        switch source {
        case let .data(d): return d
        case let .file(name, bundle): return bundle.url(forResource: name, withExtension: "json").flatMap { try? Data(contentsOf: $0) }
        }
    }
    public var body: some View {
        Canvas(key: source, read: read, controller: controller, dark: dark ?? (scheme == .dark), calm: calm, onEvent: onEvent)
    }

    #if canImport(UIKit)
    private typealias Representable = UIViewRepresentable
    #else
    private typealias Representable = NSViewRepresentable
    #endif
    private struct Canvas: Representable {
        let key: Source, read: () -> Data?, controller: TeqliController?, dark: Bool, calm: Bool, onEvent: (String) -> Void
        final class Seen { var key: Source?; var dark = false }
        func makeCoordinator() -> Seen { Seen() }
        private func update(_ view: TeqliCanvas, _ seen: Seen) {
            view.onEvent = onEvent
            if seen.key != key || (seen.dark != dark && view.scene?.document["tokens"] != nil) {
                (seen.key, seen.dark) = (key, dark)
                do {
                    guard let data = read() else { throw TeqliError(reason: "file not found") }
                    view.scene = try TeqliScene(json: data, dark: dark)
                } catch { view.scene = nil; NSLog("teqli: %@", error.localizedDescription) }
                controller?.use(view.scene) { [weak view] in view?.wake() }
            }
            view.scene?.setInput("reduceMotion", calm)
            for (k, v) in controller?.inputs ?? [:] where k == "reduceMotion" { view.scene?.setInput(k, v) }
            view.wake()
        }
        #if canImport(UIKit)
        func makeUIView(context: Context) -> TeqliCanvas { TeqliCanvas() }
        func updateUIView(_ view: TeqliCanvas, context: Context) { update(view, context.coordinator) }
        static func dismantleUIView(_ view: TeqliCanvas, coordinator: Seen) { view.rest() }
        @available(iOS 16, *) func sizeThatFits(_ p: ProposedViewSize, uiView: TeqliCanvas, context: Context) -> CGSize? { uiView.fitting(p.width, p.height) }
        #else
        func makeNSView(context: Context) -> TeqliCanvas { TeqliCanvas() }
        func updateNSView(_ view: TeqliCanvas, context: Context) { update(view, context.coordinator) }
        static func dismantleNSView(_ view: TeqliCanvas, coordinator: Seen) { view.rest() }
        func sizeThatFits(_ p: ProposedViewSize, nsView: TeqliCanvas, context: Context) -> CGSize? { nsView.fitting(p.width, p.height) }
        #endif
    }
}

#if canImport(UIKit)
public typealias PlatformView = UIView
#else
public typealias PlatformView = NSView
#endif

/// The UIKit or AppKit view underneath. Give it a `scene` to use it on its own.
public final class TeqliCanvas: PlatformView {
    public var scene: TeqliScene? { didSet { invalidateIntrinsicContentSize(); wake() } }
    public var onEvent: (String) -> Void = { _ in }
    private var last: CFTimeInterval = 0

    fileprivate func fitting(_ w: CGFloat?, _ h: CGFloat?) -> CGSize? {
        guard let s = scene?.size, s.width > 0, s.height > 0 else { return nil }
        let k = min(w.map { $0 / s.width } ?? .infinity, h.map { $0 / s.height } ?? .infinity)
        return k.isFinite ? CGSize(width: s.width * k, height: s.height * k) : s
    }
    private func toBoard(_ p: CGPoint) -> CGPoint { let s = scene?.size ?? .zero; return CGPoint(x: p.x / max(1, bounds.width) * s.width, y: p.y / max(1, bounds.height) * s.height) }
    private func move(_ p: CGPoint, present: Bool) { scene?.setPointer(toBoard(p), present: present); wake() }
    private func press(_ p: CGPoint) { scene?.press(toBoard(p)).forEach(onEvent); wake() }
    private func paint(_ c: CGContext, _ pixels: CGFloat) {
        guard let scene, scene.size.width > 0, scene.size.height > 0 else { return }
        let k = CGSize(width: bounds.width / scene.size.width, height: bounds.height / scene.size.height)
        c.clip(to: bounds); c.scaleBy(x: k.width, y: k.height)
        scene.draw(in: c, scale: max(0.5, (k.width * pixels * 4).rounded() / 4))
    }
    private func frame(_ now: CFTimeInterval) {
        guard let scene else { return rest() }
        let awake = scene.step(min(0.1, max(0, last == 0 ? 1 / 60 : now - last)))
        last = now
        scene.events().forEach(onEvent)
        #if canImport(UIKit)
        setNeedsDisplay()
        #else
        needsDisplay = true
        #endif
        if !awake { rest() }
    }

    #if canImport(UIKit)
    private var link: CADisplayLink?
    private final class Target { weak var view: TeqliCanvas?; init(_ v: TeqliCanvas) { view = v }; @objc func tick(_ l: CADisplayLink) { if let view { view.frame(l.targetTimestamp) } else { l.invalidate() } } }
    public override init(frame: CGRect) { super.init(frame: frame); isOpaque = false; contentMode = .redraw; addGestureRecognizer(UIHoverGestureRecognizer(target: self, action: #selector(hover))) }
    required init?(coder: NSCoder) { super.init(coder: coder); isOpaque = false; contentMode = .redraw }
    public override var intrinsicContentSize: CGSize { scene?.size ?? CGSize(width: UIView.noIntrinsicMetric, height: UIView.noIntrinsicMetric) }
    public func wake() {
        guard link == nil, window != nil, scene != nil else { return }
        last = 0
        link = CADisplayLink(target: Target(self), selector: #selector(Target.tick)); link!.add(to: .main, forMode: .common)
    }
    public func rest() { link?.invalidate(); link = nil }
    public override func didMoveToWindow() { super.didMoveToWindow(); if window == nil { rest() } else { wake() } }
    public override func draw(_ rect: CGRect) { if let c = UIGraphicsGetCurrentContext() { paint(c, window?.screen.scale ?? 2) } }
    public override func touchesBegan(_ t: Set<UITouch>, with e: UIEvent?) { if let p = t.first?.location(in: self) { press(p) } }
    public override func touchesMoved(_ t: Set<UITouch>, with e: UIEvent?) { if let p = t.first?.location(in: self) { move(p, present: true) } }
    public override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent?) { if let p = t.first?.location(in: self) { move(p, present: false) } }
    public override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent?) { touchesEnded(t, with: e) }
    @objc private func hover(_ g: UIHoverGestureRecognizer) { move(g.location(in: self), present: g.state == .began || g.state == .changed) }
    #else
    private var timer: Timer?
    public override var isFlipped: Bool { true }
    public override var intrinsicContentSize: NSSize { scene?.size ?? NSSize(width: NSView.noIntrinsicMetric, height: NSView.noIntrinsicMetric) }
    public func wake() {
        guard timer == nil, window != nil, scene != nil else { return }
        last = 0
        let t = Timer(timeInterval: 1 / 60, repeats: true) { [weak self] t in if let self { self.frame(CACurrentMediaTime()) } else { t.invalidate() } }
        RunLoop.main.add(t, forMode: .common); timer = t
    }
    public func rest() { timer?.invalidate(); timer = nil }
    public override func viewDidMoveToWindow() { super.viewDidMoveToWindow(); if window == nil { rest() } else { wake() } }
    public override func draw(_ rect: NSRect) { if let c = NSGraphicsContext.current?.cgContext { paint(c, window?.backingScaleFactor ?? 2) } }
    public override func updateTrackingAreas() {
        super.updateTrackingAreas(); trackingAreas.forEach(removeTrackingArea)
        addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow], owner: self))
    }
    private func at(_ e: NSEvent) -> CGPoint { convert(e.locationInWindow, from: nil) }
    public override func mouseDown(with e: NSEvent) { press(at(e)) }
    public override func mouseDragged(with e: NSEvent) { move(at(e), present: true) }
    public override func mouseMoved(with e: NSEvent) { move(at(e), present: true) }
    public override func mouseExited(with e: NSEvent) { move(at(e), present: false) }
    #endif
}
