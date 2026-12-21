// Real text controls over the fields of a design, and what VoiceOver finds in it. MIT OR Apache-2.0.
import CoreText
import SwiftUI

/// One control, on iPhone or Mac.
protocol FieldControl: PlatformView {
    /// Who hears about it, and which of the fields it is.
    var owner: Controls? { get set }
    var place: Int { get set }
    var typed: String { get set }
    /// In UTF-16, as the system counts.
    var caret: Int { get set }
    /// Letters still being put together, as in Chinese or Vietnamese: leave them alone.
    var composing: Bool { get }
    var accepts: Bool { get set }
    func style(_ font: CTFont, _ color: CGColor)
    func move(center: CGPoint, size: CGSize, turn: CGFloat, scale: CGSize)
    /// Show only this part of its box, around the centre, before scaling.
    func cut(_ r: CGRect?, scale: CGSize)
    func fade(_ opacity: CGFloat)
    func tell(wrong: String?)
}

/// Keeps a control on each field, following it as it moves, turns and fades.
final class Controls {
    private unowned let view: TeqliCanvas
    private let scene: TeqliScene
    private var all = [(field: Field, control: any FieldControl)](), showing = [String](), styles = [Int: [CGFloat]]()

    init(_ view: TeqliCanvas, _ scene: TeqliScene) {
        (self.view, self.scene) = (view, scene)
        let fields = scene.form.fields
        for (n, f) in fields.enumerated() {
            let c = makeControl(f, object(scene.nodes[f.i]["look"]), last: n == fields.count - 1)
            (c.owner, c.place) = (self, n)
            all.append((f, c)); showing.append("")
            view.addSubview(c)
        }
    }
    func remove() { for (f, c) in all { f.controlled = false; c.removeFromSuperview() } }
    func control(_ f: Field) -> (any FieldControl)? { all.first { $0.field === f }?.control }

    /// Put every control where its field is now.
    func follow() {
        let size = scene.size
        guard size.width > 0, !all.isEmpty else { return }
        let k = view.bounds.width / size.width
        for (n, (f, c)) in all.enumerated() {
            let v = scene.node(f.i), look = object(scene.nodes[f.i]["look"]), place = scene.form.place(f)
            f.controlled = place.shows
            if !place.shows, f.focused { drop() }
            c.isHidden = !place.shows
            if showing[n] != f.shown, !c.composing { c.typed = f.shown; showing[n] = f.shown }
            guard place.shows else { continue }
            let off = scene.form.isOff(f)
            if c.accepts == off { if off, f.focused { drop() }; c.accepts = !off }
            if f.kind == "password" { reveal(n, scene.form.isShown(f)) }
            let style = [k] + (v.textColor.components ?? [])
            if styles[n] != style {
                styles[n] = style
                c.style(scene.drawing.font(look, max(1, number(look["fontSize"], 16)) * k), v.textColor)
            }
            let box = CGSize(width: number(look["width"]) * k, height: number(look["height"]) * k)
            c.move(center: CGPoint(x: v.x * k, y: v.y * k), size: box, turn: v.rotation, scale: CGSize(width: v.scaleX, height: v.scaleY))
            c.cut(place.cut.map { CGRect(x: $0.minX * k, y: $0.minY * k, width: $0.width * k, height: $0.height * k) }, scale: CGSize(width: v.scaleX, height: v.scaleY))
            c.fade(v.opacity)
            c.tell(wrong: f.wrong ? f.def["wrong"] as? String ?? "" : nil)
        }
    }

    // ---- what the controls say

    func edited(_ n: Int) {
        let (f, c) = all[n]
        if c.composing { scene.form.type(f, f.plain(c.typed)); return heard() }
        let raw = c.typed, now = f.retype(raw, caret: c.caret)
        // A date on a Mac is typed, and only counts once it's whole.
        let keep = f.kind == "date" && now.value.isEmpty
        if !keep, now.text != raw { c.typed = now.text; c.caret = now.caret }
        scene.form.type(f, now.value)
        showing[n] = f.shown
        heard()
    }
    func focused(_ n: Int, _ on: Bool) { scene.form.focus(all[n].field, on); if !on, all[n].field.value.isEmpty { all[n].control.typed = "" }; heard() }
    /// Return: on to the next field, or done.
    func done(_ n: Int) {
        let (f, _) = all[n]
        scene.form.said.append("\(f.id):done")
        heard()
        guard f.focused else { return } // the app has taken it somewhere
        if let next = all.dropFirst(n + 1).first(where: { !$0.control.isHidden && $0.control.accepts }) { focus(next.control) } else if f.kind != "search" { drop() }
    }
    private func heard() { scene.events().forEach(view.onEvent); view.settleFocus(); view.wake() }
}

/// Cuts a control off at the edges of the frames it's in.
private func cutter(_ old: CALayer?, _ r: CGRect?) -> CALayer? {
    guard let r else { return nil }
    let m = old ?? CALayer()
    CATransaction.begin(); CATransaction.setDisableActions(true)
    m.backgroundColor = CGColor(gray: 0, alpha: 1); m.frame = r
    CATransaction.commit()
    return m
}
private func side(_ look: Object) -> NSTextAlignment { look["align"] as? String == "left" ? .left : look["align"] as? String == "right" ? .right : .center }

#if canImport(UIKit)
extension Controls {
    func focus(_ c: any FieldControl) { c.becomeFirstResponder() }
    func drop() { view.endEditing(true) }
    /// A password field shows what is typed, or hides it again.
    fileprivate func reveal(_ n: Int, _ on: Bool) {
        guard let c = all[n].control as? LineControl, c.isSecureTextEntry == on else { return }
        let typed = c.text
        c.isSecureTextEntry = !on
        c.text = typed // so typing goes on from the end, not over it
    }
}
private func makeControl(_ f: Field, _ look: Object, last: Bool) -> any FieldControl {
    f.kind == "long" ? LongControl(f, look) : LineControl(f, look, last: last)
}
extension FieldControl {
    func cut(_ r: CGRect?, scale _: CGSize) { layer.mask = cutter(layer.mask, r?.offsetBy(dx: bounds.midX, dy: bounds.midY)) }
    func fade(_ opacity: CGFloat) { alpha = opacity }
    func move(center c: CGPoint, size: CGSize, turn: CGFloat, scale: CGSize) {
        if bounds.size != size { bounds.size = size }
        center = c
        transform = CGAffineTransform(rotationAngle: turn).scaledBy(x: scale.width, y: scale.height)
    }
    func tell(wrong: String?) { if accessibilityHint != wrong { accessibilityHint = wrong } }
}

final class LineControl: UITextField, UITextFieldDelegate, FieldControl {
    weak var owner: Controls?
    var place = 0
    init(_ f: Field, _ look: Object, last: Bool) {
        super.init(frame: .zero)
        delegate = self
        (borderStyle, backgroundColor, textAlignment) = (.none, .clear, side(look))
        accessibilityLabel = f.label
        let auto = f.def["autofill"] as? Bool != false
        isSecureTextEntry = f.kind == "password"
        keyboardType = ["email": .emailAddress, "phone": .phonePad, "code": .numberPad, "amount": .decimalPad, "number": .numbersAndPunctuation][f.kind] ?? .default
        if auto { textContentType = ["email": .emailAddress, "password": .password, "phone": .telephoneNumber, "code": .oneTimeCode][f.kind] }
        if ["email", "password", "code"].contains(f.kind) { (autocapitalizationType, autocorrectionType, spellCheckingType) = (.none, .no, .no) }
        returnKeyType = f.kind == "search" ? .search : last ? .done : .next
        if f.kind == "date" {
            let wheel = UIDatePicker()
            (wheel.datePickerMode, wheel.preferredDatePickerStyle, wheel.timeZone, wheel.calendar) = (.date, .wheels, Field.date.timeZone, Field.date.calendar)
            if let d = Field.date.date(from: f.value) { wheel.date = d }
            wheel.addTarget(self, action: #selector(picked), for: .valueChanged)
            inputView = wheel
        }
        // These keyboards have no return key.
        if ["date", "phone", "code", "amount"].contains(f.kind) {
            let bar = UIToolbar(frame: CGRect(x: 0, y: 0, width: 320, height: 44))
            bar.items = [UIBarButtonItem(systemItem: .flexibleSpace), UIBarButtonItem(barButtonSystemItem: .done, target: self, action: #selector(finish))]
            inputAccessoryView = bar
        }
        addAction(UIAction { [weak self] _ in self?.changed() }, for: .editingChanged)
    }
    required init?(coder: NSCoder) { nil }
    private func changed() { owner?.edited(place) }
    @objc private func finish() { owner?.done(place) }
    @objc private func picked(_ wheel: UIDatePicker) { text = Field.date.string(from: wheel.date); changed() }
    func textFieldDidBeginEditing(_: UITextField) {
        owner?.focused(place, true)
        if let wheel = inputView as? UIDatePicker, typed.isEmpty { picked(wheel) }
    }
    func textFieldDidEndEditing(_: UITextField) { owner?.focused(place, false) }
    func textFieldShouldReturn(_: UITextField) -> Bool { finish(); return false }
    var typed: String { get { text ?? "" } set { text = newValue } }
    var caret: Int {
        get { selectedTextRange.map { offset(from: beginningOfDocument, to: $0.start) } ?? typed.utf16.count }
        set { if let p = position(from: beginningOfDocument, offset: newValue) { selectedTextRange = textRange(from: p, to: p) } }
    }
    var composing: Bool { markedTextRange != nil }
    var accepts: Bool { get { isEnabled } set { isEnabled = newValue } }
    func style(_ f: CTFont, _ c: CGColor) { (font, textColor, tintColor) = (f as UIFont, UIColor(cgColor: c), UIColor(cgColor: c)) }
}

final class LongControl: UITextView, UITextViewDelegate, FieldControl {
    weak var owner: Controls?
    var place = 0
    private let gap: CGFloat, along: NSTextAlignment
    init(_ f: Field, _ look: Object) {
        (gap, along) = (number(look["lineHeight"], 1.25), side(look))
        super.init(frame: .zero, textContainer: nil)
        delegate = self
        (backgroundColor, textContainerInset) = (.clear, .zero)
        textContainer.lineFragmentPadding = 0
        accessibilityLabel = f.label
    }
    required init?(coder: NSCoder) { nil }
    func textViewDidChange(_: UITextView) { owner?.edited(place) }
    func textViewDidBeginEditing(_: UITextView) { owner?.focused(place, true) }
    func textViewDidEndEditing(_: UITextView) { owner?.focused(place, false) }
    var typed: String { get { text ?? "" } set { text = newValue } }
    var caret: Int { get { selectedRange.location } set { selectedRange = NSRange(location: newValue, length: 0) } }
    var composing: Bool { markedTextRange != nil }
    var accepts: Bool { get { isEditable } set { isEditable = newValue } }
    func style(_ f: CTFont, _ c: CGColor) {
        let rows = NSMutableParagraphStyle(), size = CTFontGetSize(f)
        (rows.minimumLineHeight, rows.maximumLineHeight, rows.alignment) = (size * gap, size * gap, along)
        let look: [NSAttributedString.Key: Any] = [.font: f as UIFont, .foregroundColor: UIColor(cgColor: c), .paragraphStyle: rows]
        let at = selectedRange
        attributedText = NSAttributedString(string: typed, attributes: look)
        (typingAttributes, selectedRange, tintColor) = (look, at, UIColor(cgColor: c))
    }
}

/// A node as VoiceOver finds it.
final class PartElement: UIAccessibilityElement {
    var press: () -> Void = {}, slide: ((Double) -> Void)?
    override func accessibilityActivate() -> Bool { press(); return true }
    override func accessibilityIncrement() { slide?(1) }
    override func accessibilityDecrement() { slide?(-1) }
    func tell(_ p: Part, _ form: Form) {
        accessibilityLabel = form.words(for: p)
        let on = form.isOn(p)
        var traits: UIAccessibilityTraits = ["button": .button, "checkbox": .button, "switch": .button, "tab": .button, "image": .image, "heading": .header, "slider": .adjustable, "progress": .updatesFrequently][p.role] ?? (p.press ? .button : .staticText)
        if p.slides != nil { traits.insert(.adjustable) }
        if p.role == "tab" || p.role == "button", on == true { traits.insert(.selected) }
        if form.isOff(p) { traits.insert(.notEnabled) }
        if #available(iOS 17, *), p.role == "switch" || p.role == "checkbox" { traits.insert(.toggleButton) }
        accessibilityTraits = traits
        // The system says "on" and "off" for a toggle button in the person's language.
        accessibilityValue = p.role == "switch" || p.role == "checkbox" ? (on == true ? "1" : "0") : form.valueText(p)
    }
}
#else
extension Controls {
    func focus(_ c: any FieldControl) { view.window?.makeFirstResponder((c as? LongControl)?.page ?? c) }
    func drop() { view.window?.makeFirstResponder(nil) }
    /// A password field shows what is typed, or hides it again. AppKit hides with a class of its own, so the control is swapped.
    fileprivate func reveal(_ n: Int, _ on: Bool) {
        let (f, c) = all[n]
        guard (c is SecretControl) == on else { return }
        let look = object(scene.nodes[f.i]["look"]), now: any FieldControl = on ? LineControl(f, look) : SecretControl(f, look)
        (now.owner, now.place, now.typed) = (self, n, c.typed)
        let had = f.focused
        c.removeFromSuperview()
        view.addSubview(now)
        all[n].control = now
        styles[n] = nil
        if had { focus(now) }
    }
}
private func makeControl(_ f: Field, _ look: Object, last: Bool) -> any FieldControl {
    f.kind == "long" ? LongControl(f, look) : f.kind == "password" ? SecretControl(f, look) : LineControl(f, look)
}
extension FieldControl {
    func cut(_ r: CGRect?, scale: CGSize) {
        guard r != nil || layer?.mask != nil else { return }
        wantsLayer = true
        layer?.mask = cutter(layer?.mask, r?.applying(CGAffineTransform(scaleX: abs(scale.width), y: abs(scale.height))).offsetBy(dx: bounds.midX, dy: bounds.midY))
    }
    func fade(_ opacity: CGFloat) { if alphaValue != opacity { alphaValue = opacity } }
    fileprivate func put(_ c: CGPoint, _ size: CGSize, _ turn: CGFloat) {
        let r = CGRect(x: c.x - size.width / 2, y: c.y - size.height / 2, width: size.width, height: size.height)
        if turn == 0, frameCenterRotation == 0 { if frame != r { frame = r }; return }
        frameCenterRotation = 0
        frame = r
        frameCenterRotation = -turn * 180 / .pi
    }
    func tell(wrong: String?) { if accessibilityHelp() != wrong { setAccessibilityHelp(wrong) } }
}

/// What the two one-line controls share. AppKit hides passwords with a class of its own.
protocol Line: FieldControl where Self: NSTextField { var size: CGFloat { get set }; var base: CTFont? { get set } }
extension Line {
    fileprivate func prepare(_ f: Field, _ look: Object) {
        (isBordered, isBezeled, drawsBackground, focusRingType, alignment) = (false, false, false, .none, side(look))
        if let cell { (cell.isScrollable, cell.wraps, cell.usesSingleLineMode) = (true, false, true) }
        setAccessibilityLabel(f.label)
        if f.def["autofill"] as? Bool != false {
            contentType = ["password": .password, "code": .oneTimeCode][f.kind]
            if #available(macOS 14, *), contentType == nil { contentType = ["email": .emailAddress, "phone": .telephoneNumber][f.kind] }
        }
    }
    var typed: String { get { stringValue } set { stringValue = newValue } }
    var caret: Int {
        get { currentEditor()?.selectedRange.location ?? typed.utf16.count }
        set { currentEditor()?.selectedRange = NSRange(location: newValue, length: 0) }
    }
    var composing: Bool { (currentEditor() as? NSTextView)?.hasMarkedText() ?? false }
    var accepts: Bool { get { isEditable } set { (isEditable, isSelectable) = (newValue, newValue) } }
    func style(_ f: CTFont, _ c: CGColor) { (base, size) = (f, 0); textColor = NSColor(cgColor: c) }
    func move(center: CGPoint, size box: CGSize, turn: CGFloat, scale: CGSize) {
        // AppKit can't scale a view: the letters and the box change size instead.
        let to = base.map { CTFontGetSize($0) * abs(scale.height) } ?? 13
        if abs(size - to) > 0.01, let base { size = to; font = CTFontCreateCopyWithAttributes(base, to, nil, nil) as NSFont }
        // Its cell keeps 2 points free on either side of the letters.
        put(center, CGSize(width: box.width * abs(scale.width) + 4, height: cell?.cellSize.height ?? box.height), turn)
    }
    fileprivate func command(_ c: Selector) -> Bool {
        guard c == #selector(NSResponder.insertNewline(_:)) else { return false }
        owner?.done(place)
        return true
    }
    fileprivate func entered(_ ok: Bool) -> Bool {
        if ok { DispatchQueue.main.async { [weak self] in if let self, self.currentEditor() != nil { self.owner?.focused(self.place, true) } } }
        return ok
    }
}
final class LineControl: NSTextField, NSTextFieldDelegate, Line {
    weak var owner: Controls?
    var place = 0, size: CGFloat = 0, base: CTFont?
    init(_ f: Field, _ look: Object) { super.init(frame: .zero); delegate = self; prepare(f, look) }
    required init?(coder: NSCoder) { nil }
    override func becomeFirstResponder() -> Bool { entered(super.becomeFirstResponder()) }
    func controlTextDidChange(_: Notification) { owner?.edited(place) }
    func controlTextDidEndEditing(_: Notification) { owner?.focused(place, false) }
    func control(_: NSControl, textView _: NSTextView, doCommandBy c: Selector) -> Bool { command(c) }
}
final class SecretControl: NSSecureTextField, NSTextFieldDelegate, Line {
    weak var owner: Controls?
    var place = 0, size: CGFloat = 0, base: CTFont?
    init(_ f: Field, _ look: Object) { super.init(frame: .zero); delegate = self; prepare(f, look) }
    required init?(coder: NSCoder) { nil }
    override func becomeFirstResponder() -> Bool { entered(super.becomeFirstResponder()) }
    func controlTextDidChange(_: Notification) { owner?.edited(place) }
    func controlTextDidEndEditing(_: Notification) { owner?.focused(place, false) }
    func control(_: NSControl, textView _: NSTextView, doCommandBy c: Selector) -> Bool { command(c) }
}

final class LongControl: NSScrollView, NSTextViewDelegate, FieldControl {
    final class Page: NSTextView {
        override func becomeFirstResponder() -> Bool {
            let ok = super.becomeFirstResponder()
            if ok, let c = enclosingScrollView as? LongControl { c.owner?.focused(c.place, true) }
            return ok
        }
    }
    weak var owner: Controls?
    var place = 0
    let page = Page(frame: .zero)
    private let gap: CGFloat, along: NSTextAlignment
    private var base: CTFont?, color: CGColor = clear, size: CGFloat = 0
    init(_ f: Field, _ look: Object) {
        (gap, along) = (number(look["lineHeight"], 1.25), side(look))
        super.init(frame: .zero)
        (drawsBackground, borderType, documentView) = (false, .noBorder, page)
        page.delegate = self
        (page.drawsBackground, page.isRichText, page.allowsUndo, page.textContainerInset, page.autoresizingMask, page.isVerticallyResizable) = (false, false, true, .zero, .width, true)
        page.textContainer?.lineFragmentPadding = 0
        page.setAccessibilityLabel(f.label)
    }
    required init?(coder: NSCoder) { nil }
    func textDidChange(_: Notification) { owner?.edited(place) }
    func textDidEndEditing(_: Notification) { owner?.focused(place, false) }
    var typed: String { get { page.string } set { page.string = newValue } }
    var caret: Int { get { page.selectedRange().location } set { page.setSelectedRange(NSRange(location: newValue, length: 0)) } }
    var composing: Bool { page.hasMarkedText() }
    var accepts: Bool { get { page.isEditable } set { page.isEditable = newValue } }
    func style(_ f: CTFont, _ c: CGColor) { (base, color, size) = (f, c, 0) }
    func move(center: CGPoint, size box: CGSize, turn: CGFloat, scale: CGSize) {
        let to = base.map { CTFontGetSize($0) * abs(scale.height) } ?? 13
        if abs(size - to) > 0.01, let base {
            size = to
            let rows = NSMutableParagraphStyle()
            (rows.minimumLineHeight, rows.maximumLineHeight, rows.alignment) = (to * gap, to * gap, along)
            let look: [NSAttributedString.Key: Any] = [.font: CTFontCreateCopyWithAttributes(base, to, nil, nil) as NSFont, .foregroundColor: NSColor(cgColor: color) ?? .black, .paragraphStyle: rows]
            page.typingAttributes = look
            page.defaultParagraphStyle = rows
            page.textStorage?.setAttributes(look, range: NSRange(location: 0, length: page.string.utf16.count))
            page.insertionPointColor = NSColor(cgColor: color) ?? .black
        }
        put(center, CGSize(width: box.width * abs(scale.width), height: box.height * abs(scale.height)), turn)
    }
}

/// A node as VoiceOver finds it.
final class PartElement: NSAccessibilityElement {
    var press: () -> Void = {}, slide: ((Double) -> Void)?
    override func accessibilityPerformPress() -> Bool { press(); return true }
    override func accessibilityPerformIncrement() -> Bool { slide?(1); return slide != nil }
    override func accessibilityPerformDecrement() -> Bool { slide?(-1); return slide != nil }
    func tell(_ p: Part, _ form: Form) {
        setAccessibilityLabel(form.words(for: p))
        setAccessibilityRole(["button": .button, "checkbox": .checkBox, "switch": .checkBox, "tab": .radioButton, "progress": .progressIndicator, "image": .image, "slider": .slider, "dialog": .group][p.role] ?? (p.press ? .button : .staticText))
        setAccessibilityEnabled(!form.isOff(p))
        if let on = form.isOn(p) { setAccessibilityValue(on ? 1 : 0) } else { setAccessibilityValue(form.valueText(p)) }
    }
}
#endif
