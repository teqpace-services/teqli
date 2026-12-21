import CoreGraphics
import Foundation
import ImageIO
import SwiftUI
import XCTest
@testable import Teqli

/// Fields, dragging and numbers as words, on the two screens of demos/web/sign-up.teq.json.
final class FormTests: XCTestCase {
    static func screen(_ id: String) throws -> Data {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../../demos/web/sign-up.teq.json").standardized
        var doc = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! Object
        if id != "form" { for s in doc["screens"] as! [Object] where object(s["board"])["id"] as? String == id { doc.merge(s) { $1 } } }
        doc["screens"] = nil
        return try JSONSerialization.data(withJSONObject: doc)
    }
    func field(_ def: Object) -> Field {
        let json: Object = ["format": "teq", "formatVersion": "0.0.6", "board": ["id": "b", "width": 100, "height": 100], "nodes": [["id": "f", "type": "text", "look": ["x": 50, "y": 50, "width": 80, "height": 20], "field": def] as Object]]
        let s = try! TeqliScene(json: JSONSerialization.data(withJSONObject: json))
        return s.form.fields[0]
    }

    func testWordsWriteThemselvesIn() {
        let lines = ["Hello there", "Ada Obi"]
        XCTAssertEqual(Writing.cuts(lines, 0, nil), [0, 0])
        // 16 letters, so half is 8: "Hello the".
        XCTAssertEqual(Writing.cuts(lines, 0.5, nil), [9, 0])
        XCTAssertEqual(Writing.cuts(lines, 1, nil), [11, 7])
        // Four words: a little more than half shows two of them, the whole of the first line.
        XCTAssertEqual(Writing.cuts(lines, 0.6, "words"), [11, 0])
        XCTAssertEqual(Writing.cuts(lines, 0.75, "words"), [11, 3])
    }

    func testNumbersAsWords() {
        XCTAssertEqual(countText([:], 0.25), "25%")
        XCTAssertEqual(countText(["times": 250000, "before": "₦", "after": ""], 0.5), "₦125,000")
        XCTAssertEqual(countText(["times": 1, "places": 2, "after": ""], -1234.5), "-1,234.50")
        XCTAssertEqual(countText(["times": 1, "places": 1, "after": ""], -0.01), "0.0")
        XCTAssertEqual(countText([:], .nan), "0%")
        // Time: the number is seconds.
        XCTAssertEqual(countText(["as": "time", "times": 220], 0.3), "1:06")
        XCTAssertEqual(countText(["as": "time", "times": 1], 3725), "1:02:05")
        XCTAssertEqual(countText(["as": "time", "times": 1, "after": " left"], 59.99), "0:59 left")
        XCTAssertEqual(countText(["as": "time", "times": 1], -65), "-1:05")
        XCTAssertEqual(countText(["as": "time"], .nan), "0:00")
    }
    func testWhatIsTypedBecomesAValue() {
        let amount = field(["kind": "amount", "currency": "₦", "max": 9])
        XCTAssertEqual(amount.plain("₦25,000"), "25000")
        XCTAssertEqual(amount.plain("007"), "7")
        XCTAssertEqual(amount.plain(".5"), "0.5")
        XCTAssertEqual(amount.plain("١٢٣"), "123")
        XCTAssertEqual(amount.plain("12345678901"), "123456789")
        XCTAssertEqual(amount.retype("2500", caret: 4).text, "₦2,500")
        XCTAssertEqual(amount.retype("₦2,5000", caret: 7).caret, 7)
        XCTAssertEqual(field(["kind": "number"]).plain("-4.2"), "-4.2")
        XCTAssertEqual(field(["kind": "code", "max": 6]).plain("12 34 567"), "123456")
        XCTAssertEqual(field(["kind": "date"]).plain("2026-02-31"), "")
        XCTAssertEqual(field(["kind": "date"]).plain("2026-02-28"), "2026-02-28")
    }
    func testWhatFits() {
        func fits(_ def: Object, _ v: String) -> Bool { var d = def; d["value"] = v; return field(d).fits }
        XCTAssertTrue(fits(["kind": "email"], "")); XCTAssertFalse(fits(["kind": "email", "required": true], "  "))
        XCTAssertTrue(fits(["kind": "email"], "ada@mail.com")); XCTAssertFalse(fits(["kind": "email"], "ada@mail"))
        XCTAssertTrue(fits(["kind": "phone"], "+234 801 234 5678")); XCTAssertFalse(fits(["kind": "phone"], "12"))
        XCTAssertFalse(fits(["kind": "code", "max": 6], "123"))
        XCTAssertFalse(fits(["kind": "text", "pattern": "a|b"], "ab")); XCTAssertTrue(fits(["kind": "text", "pattern": "("], "x"))
    }
    func testALinkThatChecksMarksTheWrongOnes() throws {
        let s = try TeqliScene(json: Self.screen("form"))
        XCTAssertEqual(s.values.count, 6)
        XCTAssertTrue(s.setValue("email", "ada@mail"))
        XCTAssertEqual(s.input("email.filled"), 1)
        XCTAssertEqual(s.input("email.wrong"), 0)
        let next = CGPoint(x: 195, y: 680)
        XCTAssertEqual(s.press(next), []) // what the check does is ours, not the app's
        s.release(next)
        XCTAssertEqual(s.input("email.wrong"), 1)
        XCTAssertEqual(s.input("name.wrong"), 1)
        XCTAssertEqual(s.form.goTo?.id, "name")
        s.setValue("email", "ada@mail.com"); s.setValue("name", "Ada"); s.setValue("secret", "long enough")
        XCTAssertEqual(s.input("email.wrong"), 0)
        XCTAssertTrue(s.check())
        XCTAssertNil(s.value("nobody")); XCTAssertFalse(s.setValue("nobody", "x"))
    }
    func testDraggingSetsAValueAndATapStaysATap() throws {
        let s = try TeqliScene(json: Self.screen("home")), knob = CGPoint(x: 115, y: 300)
        s.advance(steps: 2)
        XCTAssertEqual(s.form.words(s.nodeIndex("percent")!)?.text, "25%")
        XCTAssertEqual(s.draggable(at: knob), s.nodeIndex("knob"))
        var said = s.press(knob)
        s.setPointer(CGPoint(x: 200, y: 300)); s.advance(steps: 4)
        XCTAssertEqual(s.dragged, s.nodeIndex("knob"))
        said += s.events() + s.release(CGPoint(x: 200, y: 300))
        s.setPointer(.zero, present: false); s.advance(steps: 240)
        XCTAssertEqual(s.input("goal"), 0.5)
        XCTAssertTrue(said.contains("knob:picked") && said.contains("knob:dropped"), "\(said)")
        XCTAssertEqual(s.form.words(s.nodeIndex("percent")!)?.text, "50%")
        let card = CGPoint(x: 110, y: 420)
        XCTAssertEqual(s.press(card), ["card:picked"])
        XCTAssertEqual(s.release(card), ["card:dropped", "card:tapped"])
    }
    func testVoiceOverFindsOnlyTheOpenDialog() throws {
        let s = try TeqliScene(json: Self.screen("home"))
        s.advance(steps: 2)
        func ids() -> Set<String> { Set(s.form.reachable().parts.map { s.nodes[$0.i]["id"] as! String }) }
        XCTAssertTrue(ids().isSuperset(of: ["knob", "save", "bar"])); XCTAssertFalse(ids().contains("yes"))
        _ = s.form.news()
        s.setInput("ask", true); s.advance(steps: 240)
        XCTAssertTrue(ids().contains("yes")); XCTAssertFalse(ids().contains("save"))
        let knob = s.form.parts.first { $0.slides != nil }!
        s.form.slide(knob, by: 1)
        XCTAssertEqual(s.input("goal"), 0.5)
        XCTAssertEqual(s.events(), ["knob:dropped"])
        s.setInput("goal", 1)
        XCTAssertEqual(s.form.news(), ["All of it"])
    }
    func testDarkColoursReachTheStates() throws {
        let json = ##"{"format":"teq","formatVersion":"0.0.6","board":{"id":"b","width":10,"height":10},"tokens":[{"id":"c","name":"c","type":"color","value":"#111111","dark":"#EEEEEE"},{"id":"w","name":"w","type":"words","value":{"fontSize":9},"dark":{"fontSize":20}},{"id":"s","name":"s","type":"shadow","value":{"blur":1},"dark":{"blur":7}}],"nodes":[{"id":"a","type":"rect","look":{"x":5,"y":5,"width":10,"height":10,"fill":"#111111","fontSize":9},"states":{"on":{"fill":"#111111"}},"field":{"kind":"text","hintColor":"#111111"},"tokens":{"hintColor":"c","states.on.fill":"c","words":"w","shadow":"s","states.gone.fill":"c"}}]}"##
        let n = try TeqliScene(json: Data(json.utf8), dark: true).nodes[0], look = object(n["look"]), states = object(n["states"])
        XCTAssertEqual(look["fill"] as? String, "#111111")
        XCTAssertNil(look["words"])
        XCTAssertEqual(number(object(look["shadow"])["blur"]), 7)
        XCTAssertEqual(object(states["on"])["fill"] as? String, "#EEEEEE")
        XCTAssertNil(states["gone"])
        XCTAssertEqual(object(n["field"])["hintColor"] as? String, "#EEEEEE")
    }
    func testTabsShareANumberAndOneIsOff() throws {
        let s = try TeqliScene(json: Data(#"{"format":"teq","formatVersion":"0.0.6","board":{"id":"b","width":100,"height":100},"inputs":[{"id":"tab","type":"number"},{"id":"shut","type":"boolean","default":true}],"nodes":[{"id":"a","type":"rect","look":{"x":20,"y":50,"width":20,"height":20},"access":{"role":"tab","checked":"tab","is":0}},{"id":"c","type":"rect","look":{"x":60,"y":50,"width":20,"height":20},"access":{"role":"tab","checked":"tab","is":2,"off":"shut"}}]}"#.utf8)), f = s.form
        XCTAssertEqual(f.parts.map(f.isOn), [true, false]); XCTAssertEqual(f.parts.map(f.isOff), [false, true])
        s.setInput("tab", 2); s.setInput("shut", false)
        XCTAssertEqual(f.parts.map(f.isOn), [false, true]); XCTAssertEqual(f.parts.map(f.isOff), [false, false])
    }

    #if os(macOS)
    /// Typing into the real controls, in a window that is never put on screen.
    @MainActor func testTypingInTheRealControls() throws {
        let controller = TeqliController(), data = try Self.screen("form")
        var heard = [String]()
        let host = NSHostingView(rootView: TeqliView(data: data, controller: controller) { heard.append($0) }.aspectRatio(390 / 844, contentMode: .fit))
        host.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        let window = NSWindow(contentRect: host.frame, styleMask: .borderless, backing: .buffered, defer: true)
        window.isReleasedWhenClosed = false
        window.contentView = host
        host.layoutSubtreeIfNeeded()
        func wait(_ t: Double = 0.2) { RunLoop.main.run(until: Date().addingTimeInterval(t)) }
        func find(_ v: NSView) -> TeqliCanvas? { v as? TeqliCanvas ?? v.subviews.lazy.compactMap(find).first }
        wait()
        let canvas = try XCTUnwrap(find(host)), controls = canvas.subviews.compactMap { $0 as? any FieldControl }
        XCTAssertEqual(controls.count, 6)
        XCTAssertEqual(controls[0].frame.midY, 190, accuracy: 1)
        XCTAssertTrue(controls[2] is NSSecureTextField)
        func type(_ n: Int, _ text: String) throws {
            window.makeFirstResponder((controls[n] as? LongControl)?.page ?? controls[n]); wait(0.05)
            let editor = try XCTUnwrap(window.firstResponder as? NSTextView)
            for c in text { editor.insertText(String(c), replacementRange: editor.selectedRange()) }
        }
        try type(1, "ada@mail")
        XCTAssertEqual(controller.value("email"), "ada@mail")
        XCTAssertEqual(controller.input("email.focused"), 1)
        XCTAssertEqual(controller.input("email.wrong"), 0) // not while first typing
        try type(3, "25000")
        XCTAssertEqual(controls[3].typed, "₦25,000")
        XCTAssertEqual(controller.values["amount"], "25000")
        XCTAssertEqual(controller.input("email.wrong"), 1)
        XCTAssertEqual(controller.input("email.focused"), 0)
        XCTAssertTrue(heard.contains("email:changed") && heard.contains("amount:changed"))
        try type(5, "Two\nlines")
        XCTAssertEqual(controller.value("about"), "Two\nlines")
        try type(4, "2001-02-03")
        XCTAssertEqual(controller.value("birth"), "2001-02-03")
        heard = []
        (window.firstResponder as? NSTextView)?.doCommand(by: #selector(NSResponder.insertNewline(_:))); wait(0.05)
        XCTAssertEqual(heard, ["birth:done"])
        XCTAssertEqual(controller.input("about.focused"), 1) // on to the next one
        XCTAssertFalse(controller.check()); wait(0.5)
        XCTAssertEqual(controller.input("name.focused"), 1) // the first that is wrong
        XCTAssertEqual(canvas.accessibilityChildren()?.count, 8) // six fields, the title and the button
        if let shots = ProcessInfo.processInfo.environment["SHOTS"], let rep = host.bitmapImageRepForCachingDisplay(in: host.bounds) {
            host.cacheDisplay(in: host.bounds, to: rep)
            try rep.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: shots).appendingPathComponent("form-mac.png"))
        }
        window.makeFirstResponder(nil)
    }
    #else
    @MainActor func testTypingInTheRealControls() throws {
        let canvas = TeqliCanvas(), window = UIWindow(frame: CGRect(x: 0, y: 0, width: 390, height: 844))
        var heard = [String]()
        canvas.onEvent = { heard.append($0) }
        canvas.scene = try TeqliScene(json: Self.screen("form"))
        canvas.frame = window.bounds
        window.addSubview(canvas); window.isHidden = false
        func wait(_ t: Double = 0.2) { RunLoop.main.run(until: Date().addingTimeInterval(t)) }
        canvas.layoutIfNeeded(); wait()
        let scene = canvas.scene!, controls = canvas.subviews.compactMap { $0 as? any FieldControl }
        XCTAssertEqual(controls.count, 6)
        XCTAssertEqual(controls[0].center.y, 190, accuracy: 1)
        let email = try XCTUnwrap(controls[1] as? LineControl), secret = try XCTUnwrap(controls[2] as? LineControl), amount = try XCTUnwrap(controls[3] as? LineControl)
        XCTAssertEqual(email.keyboardType, .emailAddress); XCTAssertTrue(secret.isSecureTextEntry); XCTAssertNotNil((controls[4] as? LineControl)?.inputView)
        XCTAssertTrue(email.becomeFirstResponder())
        for c in "ada@mail" { email.insertText(String(c)) }
        XCTAssertEqual(scene.value("email"), "ada@mail")
        XCTAssertEqual(scene.input("email.focused"), 1); XCTAssertEqual(scene.input("email.wrong"), 0)
        XCTAssertFalse(email.textFieldShouldReturn(email))
        XCTAssertTrue(secret.isFirstResponder)
        XCTAssertEqual(scene.input("email.wrong"), 1)
        amount.becomeFirstResponder()
        for c in "25000" { amount.insertText(String(c)) }
        XCTAssertEqual(amount.text, "₦25,000"); XCTAssertEqual(scene.value("amount"), "25000")
        XCTAssertTrue(heard.contains("email:done") && heard.contains("amount:changed"))
        XCTAssertFalse(scene.check()); canvas.settleFocus()
        XCTAssertEqual(scene.input("name.focused"), 1)
        XCTAssertEqual(canvas.accessibilityElements?.count, 8)
        let button = try XCTUnwrap(canvas.accessibilityElements?.compactMap { $0 as? PartElement }.first { $0.accessibilityTraits.contains(.button) })
        XCTAssertEqual(button.accessibilityLabel, "Continue")
        XCTAssertTrue(button.accessibilityActivate())
        wait(0.4)
        if let shots = ProcessInfo.processInfo.environment["SHOTS"] {
            let image = UIGraphicsImageRenderer(bounds: window.bounds).image { window.layer.render(in: $0.cgContext) }
            try image.pngData()?.write(to: URL(fileURLWithPath: shots).appendingPathComponent("form-ios.png"))
        }
        canvas.endEditing(true)
    }
    #endif
}
