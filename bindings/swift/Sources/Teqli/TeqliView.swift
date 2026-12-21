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
    /// An input's value now, whether the app or the design set it. Booleans are 0 or 1.
    public func input(_ id: String) -> Double? { scene?.input(id) }
    /// What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31".
    public func value(_ id: String) -> String? { scene?.value(id) }
    @discardableResult public func setValue(_ id: String, _ text: String) -> Bool { defer { waken() }; return scene?.setValue(id, text) ?? false }
    /// What every field holds, by node id.
    public var values: [String: String] { scene?.values ?? [:] }
    /// Check every field that shows: marks the wrong ones, goes to the first, and returns whether all are fine.
    @discardableResult public func check() -> Bool { defer { waken() }; return scene?.check() ?? true }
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
                let same = seen.key == key // only its colours change
                (seen.key, seen.dark) = (key, dark)
                do {
                    guard let data = read() else { throw TeqliError(reason: "file not found") }
                    let scene = try TeqliScene(json: data, dark: dark), old = same ? view.scene : nil
                    if let old { scene.form.take(from: old.form) }
                    view.scene = scene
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
    public var scene: TeqliScene? { didSet {
        controls?.remove(); controls = scene.map { Controls(self, $0) }; elements = [:]; invalidateIntrinsicContentSize(); wake()
        scene?.onFeel = { what, kind in MainActor.assumeIsolated { what == Feel.buzz ? Feel.buzz(kind) : Feel.play(kind) } }
    } }
    private var controls: Controls?, elements = [Int: PartElement](), reached = [Int]()
    public var onEvent: (String) -> Void = { _ in }
    private var last: CFTimeInterval = 0

    fileprivate func fitting(_ w: CGFloat?, _ h: CGFloat?) -> CGSize? {
        guard let s = scene?.shown, s.width > 0, s.height > 0 else { return nil }
        let k = min(w.map { $0 / s.width } ?? .infinity, h.map { $0 / s.height } ?? .infinity)
        return k.isFinite ? CGSize(width: s.width * k, height: s.height * k) : s
    }
    private func toBoard(_ p: CGPoint) -> CGPoint { let s = scene?.shown ?? .zero; return CGPoint(x: p.x / max(1, bounds.width) * s.width, y: p.y / max(1, bounds.height) * s.height) }
    private func move(_ p: CGPoint, present: Bool) { scene?.setPointer(toBoard(p), present: present); wake() }
    private func press(_ p: CGPoint) {
        if scene?.form.fields.contains(where: \.focused) == true { controls?.drop() }
        scene?.press(toBoard(p)).forEach(onEvent); settleFocus(); wake()
    }
    private func release(_ p: CGPoint) { scene?.release(toBoard(p)).forEach(onEvent); settleFocus(); wake() }
    /// After a check, the first field that is wrong gets the focus.
    func settleFocus() {
        guard let form = scene?.form, let f = form.goTo else { return }
        form.goTo = nil
        if let c = controls?.control(f) { controls?.focus(c) }
    }
    /// What VoiceOver finds, in the order it was drawn. Nodes that are faded out, or behind a dialog, aren't there.
    private func found() -> [Any] {
        guard let scene, scene.shown.width > 0 else { return [] }
        let (parts, fields) = scene.form.reachable(), k = bounds.width / scene.shown.width
        var out = [(Int, Any)]()
        for p in parts {
            let e = elements[p.i] ?? makeElement(p), v = scene.node(p.i), look = object(scene.nodes[p.i]["look"]), w = number(look["width"]), h = number(look["height"])
            elements[p.i] = e
            e.tell(p, scene.form)
            place(e, CGRect(x: -w / 2, y: -h / 2, width: w, height: h).applying(v.transform).applying(CGAffineTransform(scaleX: k, y: k)))
            out.append((p.i, e))
        }
        for f in fields { if let c = controls?.control(f), !c.isHidden { out.append((f.i, c)) } }
        return out.sorted { $0.0 < $1.0 }.map(\.1)
    }
    private func prepare(_ e: PartElement, _ p: Part) -> PartElement {
        e.press = { [weak self] in
            guard let self, let v = self.scene?.node(p.i), p.press, self.scene?.form.isOff(p) == false else { return }
            let at = CGPoint(x: v.x, y: v.y)
            self.scene?.press(at).forEach(self.onEvent); self.scene?.release(at).forEach(self.onEvent); self.scene?.setPointer(at, present: false)
            self.settleFocus(); self.wake()
        }
        if p.slides != nil { e.slide = { [weak self] by in guard let self, let scene = self.scene else { return }; scene.form.slide(p, by: by); scene.events().forEach(self.onEvent); self.wake() } }
        return e
    }
    private func paint(_ c: CGContext, _ pixels: CGFloat) {
        guard let scene, scene.shown.width > 0, scene.shown.height > 0 else { return }
        let k = CGSize(width: bounds.width / scene.shown.width, height: bounds.height / scene.shown.height)
        c.clip(to: bounds); c.scaleBy(x: k.width, y: k.height)
        scene.draw(in: c, scale: max(0.5, (k.width * pixels * 4).rounded() / 4))
    }
    private func frame(_ now: CFTimeInterval) {
        guard let scene else { return rest() }
        let awake = scene.step(min(0.1, max(0, last == 0 ? 1 / 60 : now - last)))
        last = now
        scene.events().forEach(onEvent)
        settleFocus()
        controls?.follow()
        speak(scene.form)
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
    public override func layoutSubviews() { super.layoutSubviews(); controls?.follow() }
    /// A list around it scrolls, except from something that can be dragged.
    public override func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
        guard let scene, g.view !== self, let pan = g as? UIPanGestureRecognizer else { return super.gestureRecognizerShouldBegin(g) }
        let p = pan.location(in: self), by = pan.translation(in: self)
        return scene.dragged == nil && scene.draggable(at: toBoard(CGPoint(x: p.x - by.x, y: p.y - by.y))) == nil
    }
    public override var isAccessibilityElement: Bool { get { false } set {} }
    public override var accessibilityElements: [Any]? { get { let all = found(); return all.isEmpty ? nil : all } set {} }
    private func makeElement(_ p: Part) -> PartElement { prepare(PartElement(accessibilityContainer: self), p) }
    private func place(_ e: PartElement, _ r: CGRect) { e.accessibilityFrameInContainerSpace = r }
    private func speak(_ form: Form) {
        for t in form.news() { UIAccessibility.post(notification: .announcement, argument: t) }
        guard UIAccessibility.isVoiceOverRunning else { return }
        let now = form.reachable().parts.map(\.i)
        if now != reached { UIAccessibility.post(notification: .layoutChanged, argument: nil); reached = now }
    }
    required init?(coder: NSCoder) { super.init(coder: coder); isOpaque = false; contentMode = .redraw }
    public override var intrinsicContentSize: CGSize { scene?.shown ?? CGSize(width: UIView.noIntrinsicMetric, height: UIView.noIntrinsicMetric) }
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
    public override func touchesEnded(_ t: Set<UITouch>, with e: UIEvent?) { if let p = t.first?.location(in: self) { release(p); move(p, present: false) } }
    public override func touchesCancelled(_ t: Set<UITouch>, with e: UIEvent?) { if let p = t.first?.location(in: self) { move(p, present: false) } }
    @objc private func hover(_ g: UIHoverGestureRecognizer) { move(g.location(in: self), present: g.state == .began || g.state == .changed) }
    #else
    private var timer: Timer?
    public override var isFlipped: Bool { true }
    public override var intrinsicContentSize: NSSize { scene?.shown ?? NSSize(width: NSView.noIntrinsicMetric, height: NSView.noIntrinsicMetric) }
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
    public override func layout() { super.layout(); controls?.follow() }
    public override func accessibilityChildren() -> [Any]? { let all = found(); return all.isEmpty ? super.accessibilityChildren() : all }
    private func makeElement(_ p: Part) -> PartElement { let e = prepare(PartElement(), p); e.setAccessibilityParent(self); return e }
    private func place(_ e: PartElement, _ r: CGRect) { if let window { e.setAccessibilityFrame(window.convertToScreen(convert(r, to: nil))) } }
    private func speak(_ form: Form) {
        for t in form.news() { NSAccessibility.post(element: window ?? self, notification: .announcementRequested, userInfo: [.announcement: t, .priority: NSAccessibilityPriorityLevel.medium.rawValue]) }
    }
    private func at(_ e: NSEvent) -> CGPoint { convert(e.locationInWindow, from: nil) }
    public override func mouseDown(with e: NSEvent) { press(at(e)) }
    public override func mouseUp(with e: NSEvent) { release(at(e)) }
    public override func mouseDragged(with e: NSEvent) { move(at(e), present: true) }
    public override func mouseMoved(with e: NSEvent) { move(at(e), present: true) }
    public override func mouseExited(with e: NSEvent) { move(at(e), present: false) }
    #endif
}
