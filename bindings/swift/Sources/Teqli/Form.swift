// What a design has to type in, the numbers it shows as words, and what it tells VoiceOver.
// Worked out as in bindings/web/player.js: see "Fields" in spec/README.md. MIT OR Apache-2.0.
import CoreGraphics
import Foundation

typealias Object = TeqliScene.Object

private func grouped(_ digits: String) -> String {
    var out = ""
    for (i, c) in digits.enumerated() { if i > 0, (digits.count - i) % 3 == 0 { out.append(",") }; out.append(c) }
    return out
}
private func whole(_ v: Any?) -> Int { Int(clamp(number(v), 0, 1e6)) }
private func matches(_ text: String, _ pattern: String) -> Bool { text.range(of: "\\A(?:\(pattern))\\z", options: .regularExpression) != nil }

/// What a node with `counts` shows for the input's value: before + number + after.
func countText(_ c: Object, _ value: Double) -> String {
    if c["as"] as? String == "time" {
        let n = (value.isFinite ? value : 0) * ((c["times"] as? NSNumber)?.doubleValue ?? 100)
        let all = Int(min(1e12, (abs(n) + 1e-9).rounded(.down))), h = all / 3600, m = all / 60 % 60
        let two = { (v: Int) in v < 10 ? "0\(v)" : "\(v)" }
        return "\(c["before"] as? String ?? "")\(n < 0 && all > 0 ? "-" : "")\(h > 0 ? "\(h):\(two(m))" : "\(m)"):\(two(all % 60))\(c["after"] as? String ?? "")"
    }
    let places = min(6, whole(c["places"])), n = (value.isFinite ? value : 0) * ((c["times"] as? NSNumber)?.doubleValue ?? 100)
    var digits = String(Int(min(1e15, (abs(n) * pow(10, Double(places)) + 0.5).rounded(.down))))
    let some = digits.contains { $0 != "0" }
    digits = String(repeating: "0", count: max(0, places + 1 - digits.count)) + digits
    return "\(c["before"] as? String ?? "")\(n < 0 && some ? "-" : "")\(grouped(String(digits.dropLast(places))))\(places > 0 ? "." + digits.suffix(places) : "")\(c["after"] as? String ?? "%")"
}

/// A node to type in, and what has been typed.
final class Field {
    let i: Int, id: String, def: Object, kind: String, hint: String, label: String
    fileprivate(set) var value = "", wrong = false, focused = false
    /// A control shows what is typed. Without one, the drawing does.
    var controlled = false
    fileprivate var over = [Int](), cut = [Int]()

    fileprivate init(_ i: Int, _ node: Object, _ def: Object) {
        (self.i, self.def) = (i, def)
        id = node["id"] as? String ?? ""
        kind = def["kind"] as? String ?? "text"
        hint = def["hint"] as? String ?? object(node["look"])["text"] as? String ?? ""
        label = [def["label"], hint, node["name"], id].lazy.compactMap { $0 as? String }.first { !$0.isEmpty } ?? id
        value = plain(def["value"] as? String ?? "")
    }
    var isNumber: Bool { kind == "number" || kind == "amount" }

    /// The value for what was typed or pasted: plain digits for an amount, whatever it looked like.
    func plain(_ typed: String) -> String {
        var v = typed, most = whole(def["max"]) > 0 ? whole(def["max"]) : Int.max
        if kind == "date" { return Field.date.date(from: v).map(Field.date.string) == v ? v : "" }
        if isNumber || kind == "code" || kind == "phone" { v = String(v.map { c in ("\u{0660}"..."\u{0669}").contains(c) || ("\u{06F0}"..."\u{06F9}").contains(c) ? Character(String(c.wholeNumberValue ?? 0)) : c }) }
        if kind == "code" { v.removeAll { $0.isWhitespace } }
        guard isNumber else { return String(v.prefix(most)) }
        let minus = kind == "number" && v.trimmingCharacters(in: .whitespaces).hasPrefix("-") ? "-" : ""
        v = v.filter { c in if c == "." { return true }; guard c.isASCII, c.isNumber, most > 0 else { return false }; most -= 1; return true }
        let parts = v.split(separator: ".", omittingEmptySubsequences: false)
        var start = String(parts.first ?? "")
        while start.count > 1, start.first == "0" { start.removeFirst() }
        return minus + (parts.count > 1 ? "\(start.isEmpty ? "0" : start).\(parts.dropFirst().joined())" : start)
    }
    static let date: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "yyyy-MM-dd"
        return f
    }()
    /// What the field shows: an amount gets its currency and thousands separators.
    var shown: String {
        guard kind == "amount", !value.isEmpty else { return value }
        let parts = value.split(separator: ".", omittingEmptySubsequences: false)
        return "\(def["currency"] as? String ?? "")\(grouped(String(parts[0])))\(parts.count > 1 ? ".\(parts[1])" : "")"
    }
    /// Whether it's all right. Empty is, unless the field is required.
    var fits: Bool {
        if value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return def["required"] as? Bool != true }
        switch kind {
        case "email": if !matches(value, "[^\\s@]+@[^\\s@]+\\.[^\\s@.]{2,}") { return false }
        case "number", "amount": if !matches(value, "-?\\d+(\\.\\d+)?") { return false }
        case "phone": if !matches(value, "\\+?[\\d\\s().-]+") || !(5...15).contains(value.filter(\.isNumber).count) { return false }
        case "code": if whole(def["max"]) > 0, value.count != whole(def["max"]) { return false }
        default: break
        }
        // A pattern nobody can read can't be failed.
        guard let p = def["pattern"] as? String, !p.isEmpty, (try? NSRegularExpression(pattern: p)) != nil else { return true }
        return matches(value, p)
    }
    /// What the text should become after an edit that left it as `raw`, and where the caret goes. Positions are UTF-16.
    func retype(_ raw: String, caret: Int) -> (text: String, caret: Int, value: String) {
        var raw = raw as NSString
        // On many keyboards the decimal key is a comma.
        if isNumber, caret > 0, caret <= raw.length, raw.length == (shown as NSString).length + 1, !value.contains("."), raw.substring(with: NSRange(location: caret - 1, length: 1)) == "," {
            raw = raw.replacingCharacters(in: NSRange(location: caret - 1, length: 1), with: ".") as NSString
        }
        let was = value, v = plain(raw as String)
        value = v
        let text = shown
        value = was
        guard isNumber, text != raw as String else { return (text, min(caret, (text as NSString).length), v) }
        // The same digits stay to the left of the caret.
        func counts(_ c: Character) -> Bool { c.isNumber || c == "." || c == "-" }
        var left = raw.substring(to: min(caret, raw.length)).filter(counts).count
        let letters = Array(text)
        var at = kind == "amount" && !text.isEmpty ? (def["currency"] as? String ?? "").count : 0
        while left > 0, at < letters.count { if counts(letters[at]) { left -= 1 }; at += 1 }
        return (text, (String(letters.prefix(at)) as NSString).length, v)
    }
}

/// What a node is to VoiceOver and the keyboard.
struct Part {
    let i: Int, role: String, label: String, press: Bool, slides: String?, access: Object

    init?(_ i: Int, _ n: Object) {
        (self.i, access) = (i, object(n["access"]))
        press = (object(n["behavior"])["rules"] as? [Object] ?? []).contains { object($0["when"])["press"] != nil }
        slides = object(n["drag"])["input"] as? String
        let asked = access["role"] as? String ?? ""
        guard asked != "none", n["field"] as? Object == nil else { return nil }
        role = !asked.isEmpty ? asked : press ? "button" : slides != nil ? "slider" : access["value"] != nil ? "progress" : access["label"] != nil ? "group" : ""
        if role.isEmpty { return nil }
        label = [access["label"], object(n["look"])["text"], n["name"], n["id"]].lazy.compactMap { $0 as? String }.first { !$0.isEmpty } ?? ""
    }
    var value: String? { access["value"] as? String ?? slides }
}

/// The fields of a scene, and the rest of what isn't in the core.
final class Form {
    static let check = "teqli-check"
    private static let unseen: CGFloat = 0.02 // fainter than this counts as not there

    private unowned let scene: TeqliScene
    private let nodes: [Object]
    private var parents = [Int?]()
    private(set) var fields = [Field]()
    private(set) var parts = [Part]()
    private var counts = [Int: Object](), typing = [Int: Field]()
    /// Events waiting to be heard, and the field that wants the focus after a check.
    var said = [String](), goTo: Field?
    private var was = [Int: Double](), showed = Set<Int>(), listened = false

    init(_ scene: TeqliScene, cuts: [[Int]], masks: Set<Int>) {
        (self.scene, nodes) = (scene, scene.nodes)
        let at = Dictionary(nodes.enumerated().compactMap { i, n in (n["id"] as? String).map { ($0, i) } }, uniquingKeysWith: { a, _ in a })
        parents = nodes.map { (object($0["rig"])["parent"] as? String).flatMap { at[$0] } }
        for (i, n) in nodes.enumerated() {
            if let c = n["counts"] as? Object { counts[i] = c }
            if let p = Part(i, n) { parts.append(p) }
            guard let def = n["field"] as? Object, !masks.contains(i) else { continue }
            let f = Field(i, n, def)
            f.cut = cuts[i]
            // What may lie on top of it: things that stop presses, and things you can't see through.
            f.over = nodes.indices.filter { j in
                let type = nodes[j]["type"] as? String, look = object(nodes[j]["look"])
                return j > i && !attached(j, to: i) && !masks.contains(j) && (nodes[j]["stops"] as? Bool == true || (type != "group" && type != "text" && (look["fill"] ?? look["gradient"] ?? look["image"]) != nil))
            }
            fields.append(f); typing[i] = f
            tell(f)
        }
    }

    func attached(_ i: Int, to: Int) -> Bool {
        var at: Int? = i, depth = 0
        while let k = at, depth <= nodes.count { if k == to { return true }; at = parents[k]; depth += 1 }
        return false
    }
    func field(_ id: String) -> Field? { fields.first { $0.id == id } }

    // ---- typing

    func type(_ f: Field, _ value: String, quietly: Bool = false) {
        guard value != f.value else { return }
        f.value = value
        if f.wrong, f.fits { f.wrong = false }
        if !quietly { said.append("\(f.id):changed") }
        tell(f)
    }
    func focus(_ f: Field, _ on: Bool) {
        guard on != f.focused else { return }
        f.focused = on
        if !on { f.wrong = !f.fits }
        tell(f)
    }
    private func tell(_ f: Field) {
        scene.setInput("\(f.id).focused", f.focused); scene.setInput("\(f.id).filled", !f.value.isEmpty); scene.setInput("\(f.id).wrong", f.wrong)
    }
    /// Check every field that shows. Marks the wrong ones; the first of them gets the focus.
    func checkAll() -> Bool {
        goTo = nil
        for f in fields {
            f.wrong = !isOff(f) && scene.node(f.i).opacity >= Self.unseen && !f.fits
            if f.wrong, goTo == nil { goTo = f }
            tell(f)
        }
        return goTo == nil
    }
    /// The same design again, in other colours: keep what was typed.
    func take(from old: Form) { for f in old.fields { if let mine = field(f.id), mine.kind == f.kind { mine.value = f.value; mine.wrong = f.wrong; tell(mine) } } }
    func isOff(_ f: Field) -> Bool { scene.input("\(f.id).off") ?? 0 != 0 }
    /// A password shows what is typed while its `.shown` input is on.
    func isShown(_ f: Field) -> Bool { f.kind == "password" && scene.input("\(f.id).shown") ?? 0 != 0 }

    /// Whether a field shows, and the part of its box that isn't cut off, around its centre.
    func place(_ f: Field) -> (shows: Bool, cut: CGRect?) {
        func box(_ j: Int) -> CGRect {
            let v = scene.node(j), look = object(nodes[j]["look"]), w = number(look["width"]), h = number(look["height"])
            return CGRect(x: -w / 2, y: -h / 2, width: w, height: h).applying(v.transform)
        }
        let v = scene.node(f.i)
        guard v.opacity >= Self.unseen else { return (false, nil) }
        let me = f.over.isEmpty ? .zero : box(f.i)
        let covered = f.over.contains { j in
            let o = scene.node(j), look = object(nodes[j]["look"])
            guard o.opacity >= Self.unseen else { return false }
            if nodes[j]["stops"] as? Bool == true { return box(j).intersects(me) }
            return o.opacity * (look["gradient"] ?? look["image"] != nil ? 1 : o.fill.alpha) > 0.9 && box(j).contains(me)
        }
        if covered { return (false, nil) }
        let look = object(nodes[f.i]["look"]), w = number(look["width"]), h = number(look["height"]), own = CGRect(x: -w / 2, y: -h / 2, width: w, height: h)
        var cut = own
        for j in f.cut { cut = cut.intersection(box(j).applying(v.transform.inverted())) }
        return (!cut.isNull, cut.insetBy(dx: -0.01, dy: -0.01).contains(own) ? nil : cut)
    }

    // ---- words the drawing shows instead of the design's own

    struct Words: Hashable { var text: String; var color: String?; var field = false; var long = false }
    func words(_ i: Int) -> Words? {
        if let c = counts[i] { return Words(text: countText(c, scene.input(c["input"] as? String ?? "") ?? 0)) }
        guard let f = typing[i] else { return nil }
        let look = object(nodes[i]["look"])
        if f.value.isEmpty {
            // Hints without a colour of their own get the text's, at 55%.
            let color = f.def["hintColor"] as? String ?? "\((look["textColor"] as? String ?? "#1D1B29").prefix(7))8C"
            return Words(text: f.hint, color: color, field: f.hint != look["text"] as? String || f.kind == "long", long: f.kind == "long")
        }
        if f.controlled { return Words(text: "") }
        return Words(text: f.kind == "password" && !isShown(f) ? String(repeating: "\u{2022}", count: f.value.count) : f.shown, field: true, long: f.kind == "long")
    }

    // ---- VoiceOver

    /// The parts that can be reached now, in order: only those of a dialog while one is open.
    func reachable() -> (parts: [Part], fields: [Field]) {
        let dialogs = parts.filter { $0.role == "dialog" }, open = dialogs.last { shows($0.i) }, shut = dialogs.filter { !shows($0.i) }
        func can(_ i: Int) -> Bool { !scene.isHidden(i) && !shut.contains { attached(i, to: $0.i) } && (open.map { attached(i, to: $0.i) } ?? true) }
        return (parts.filter { can($0.i) && (shows($0.i) || $0.press) }, fields.filter { can($0.i) && shows($0.i) })
    }
    private func shows(_ i: Int) -> Bool { scene.node(i).opacity >= Self.unseen }
    /// Whether it's ticked or chosen, or nil if that isn't something it can be.
    func isOn(_ p: Part) -> Bool? {
        guard let v = (p.access["checked"] as? String).flatMap(scene.input) else { return nil }
        return (p.access["is"] as? NSNumber).map { $0.doubleValue == v } ?? (v != 0)
    }
    func isOff(_ p: Part) -> Bool { (p.access["off"] as? String).flatMap(scene.input) ?? 0 != 0 }
    func words(for p: Part) -> String { p.access["label"] == nil ? counts[p.i].map { _ in words(p.i)?.text ?? "" } ?? p.label : p.label }
    func valueText(_ p: Part) -> String? {
        guard let id = p.value, let v = scene.input(id) else { return nil }
        return object(p.access["says"])[v == v.rounded() && abs(v) < 1e9 ? String(Int(v)) : String(v)] as? String ?? (p.role == "progress" || p.role == "slider" ? "\(Int((min(1, max(0, v)) * 100).rounded()))%" : nil)
    }
    /// What should be read out since the last time: numbers with words of their own, and alerts that came up.
    func news() -> [String] {
        var out = [String]()
        for p in parts {
            let seen = shows(p.i) && !scene.isHidden(p.i)
            if p.access["says"] is Object, let v = p.value.flatMap(scene.input) {
                if listened, seen, v != was[p.i], let t = valueText(p), !t.hasSuffix("%") { out.append(t) }
                was[p.i] = v
            }
            if p.role == "alert" || p.role == "status" {
                if listened, seen, !showed.contains(p.i) { out.append(words(for: p)) }
                if seen { showed.insert(p.i) } else { showed.remove(p.i) }
            }
        }
        listened = true
        return out
    }
    /// One stop further, or a twentieth.
    func slide(_ p: Part, by: Double) {
        guard let id = p.slides, let v = scene.input(id), !isOff(p) else { return }
        let steps = whole(object(nodes[p.i]["drag"])["steps"]), gaps = steps >= 2 ? Double(steps - 1) : 20
        let to = min(1, max(0, steps >= 2 ? ((v * gaps).rounded() + by) / gaps : ((v + by / gaps) * 1e6).rounded() / 1e6))
        guard to != v else { return }
        scene.setInput(id, to)
        said.append("\(nodes[p.i]["id"] as? String ?? ""):dropped")
    }
}
