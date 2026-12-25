import CoreGraphics
import Foundation
import ImageIO
import SwiftUI
import XCTest
@testable import Teqli

final class TeqliTests: XCTestCase {
    static let examples = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../../examples").standardized
    func load(_ name: String, dark: Bool = false) throws -> TeqliScene { try TeqliScene(json: Data(contentsOf: Self.examples.appendingPathComponent("\(name).teq.json")), dark: dark) }
    func picture(_ s: TeqliScene, _ k: CGFloat = 2) -> CGContext {
        let w = Int(s.size.width * k), h = Int(s.size.height * k)
        let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: sRGB, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        c.translateBy(x: 0, y: CGFloat(h)); c.scaleBy(x: k, y: -k)
        s.draw(in: c, scale: k)
        return c
    }

    func testEveryExampleIsDrawn() throws {
        let shots = ProcessInfo.processInfo.environment["SHOTS"].map { URL(fileURLWithPath: $0) }
        let files = try FileManager.default.contentsOfDirectory(atPath: Self.examples.path).filter { $0.hasSuffix(".teq.json") }
        XCTAssertGreaterThan(files.count, 10)
        for file in files {
            let name = file.replacingOccurrences(of: ".teq.json", with: ""), scene = try load(name)
            if name == "saved-message" { scene.setInput("show", true); scene.advance(steps: 120) } // empty until it has something to say
            let c = picture(scene), p = c.data!.assumingMemoryBound(to: UInt8.self)
            let first = (p[0], p[1], p[2])
            XCTAssertTrue(stride(from: 0, to: c.width * c.height * 4, by: 4).contains { (p[$0], p[$0 + 1], p[$0 + 2]) != first }, "\(name) is blank")
            if let shots, let out = CGImageDestinationCreateWithURL(shots.appendingPathComponent("\(name).png") as CFURL, "public.png" as CFString, 1, nil) {
                CGImageDestinationAddImage(out, c.makeImage()!, nil); CGImageDestinationFinalize(out)
            }
        }
    }
    /// Every way to fill, outline, shade and dress words: spec/samples/looks.teq.json, looked at in a few places.
    func testEveryLookIsDrawn() throws {
        let s = try TeqliScene(json: Data(contentsOf: Self.examples.appendingPathComponent("../spec/samples/looks.teq.json"))), c = picture(s), p = c.data!.assumingMemoryBound(to: UInt8.self)
        if let shots = ProcessInfo.processInfo.environment["SHOTS"], let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: shots).appendingPathComponent("looks-swift.png") as CFURL, "public.png" as CFString, 1, nil) { CGImageDestinationAddImage(out, c.makeImage()!, nil); CGImageDestinationFinalize(out) }
        func at(_ x: Int, _ y: Int) -> [Int] { let i = (y * 2 * c.width + x * 2) * 4; return [Int(p[i]), Int(p[i + 1]), Int(p[i + 2])] }
        func near(_ x: Int, _ y: Int, _ want: [Int], _ what: String) { XCTAssertTrue(zip(at(x, y), want).allSatisfy { abs($0 - $1) < 12 }, "\(what): \(at(x, y)), not \(want)") }
        let orange = [255, 138, 101], dark = [35, 23, 51], white = [255, 255, 255]
        near(24, 24, white, "a round corner"); near(117, 23, orange, "a sharp corner"); near(385, 55, dark, "an outline inside"); near(376, 55, white, "nothing outside it"); near(505, 55, dark, "an outline outside"); near(515, 55, orange, "nothing inside it")
        near(380, 155, [255, 213, 79], "a second outline"); near(143, 265, [60, 36, 57], "a shadow inside"); near(190, 265, orange, "none in the middle"); near(385, 265, [123, 63, 196], "a shadow made bigger")
    }
    func testAPressIsHeardAndChangesTheState() throws {
        let s = try load("like-button"), i = s.nodeIndex("heart")!
        XCTAssertEqual(s.press(CGPoint(x: 200, y: 150)), ["heart:liked"])
        s.advance(steps: 240)
        XCTAssertEqual(s.state(i), "on")
        XCTAssertEqual(s.node(i).fill.components![0], 0xBC / 255, accuracy: 0.01)
    }
    func testItSettlesAndWakes() throws {
        let s = try load("shy-delete")
        s.setInput("reduceMotion", true)
        XCTAssertTrue((0..<1200).contains { _ in !s.step(1 / 60) }, "it never came to rest")
        s.setInput("reduceMotion", false)
        s.setPointer(CGPoint(x: s.size.width / 2, y: s.size.height / 2))
        XCTAssertTrue((0..<10).contains { _ in s.step(1 / 60) })
    }
    func testGlassBlursWhatIsBehindAndATallScreenShowsPartOfItself() throws {
        let doc = """
        {"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":100,"height":300,"scroll":100},"nodes":[
          {"id":"red","type":"rect","look":{"x":25,"y":50,"width":50,"height":100,"fill":"#FF0000"}},
          {"id":"blue","type":"rect","look":{"x":75,"y":50,"width":50,"height":100,"fill":"#0000FF"}},
          {"id":"glass","type":"rect","look":{"x":50,"y":50,"width":60,"height":40,"fill":"#FFFFFF00","backBlur":8}}]}
        """
        let s = try TeqliScene(json: Data(doc.utf8))
        XCTAssertEqual(s.shown, CGSize(width: 100, height: 100))
        XCTAssertEqual(s.size, CGSize(width: 100, height: 300))
        let c = picture(s), px = c.data!.assumingMemoryBound(to: UInt8.self), row = c.bytesPerRow
        func at(_ x: Int, _ y: Int) -> (r: UInt8, b: UInt8) { let o = y * 2 * row + x * 2 * 4; return (px[o], px[o + 2]) }
        let mixed = at(53, 50), plain = at(53, 10)
        XCTAssertGreaterThan(mixed.r, 40, "behind the glass, red runs into blue")
        XCTAssertGreaterThan(mixed.b, 40)
        XCTAssertLessThan(plain.r, 10, "outside it, blue stays blue")
    }

    @MainActor func testAPressBuzzesAndSoundsOnlyWhenTheDesignSaysSo() throws {
        let doc = """
        {"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":100,"height":100},"feel":{"buzz":true,"sound":true},"nodes":[
          {"id":"go","type":"rect","look":{"x":50,"y":50,"width":60,"height":40},"behavior":{"rules":[{"when":{"press":true},"then":[{"feel":"oops"},{"emit":"go"}]}]}}]}
        """
        let s = try TeqliScene(json: Data(doc.utf8))
        var felt = [String]()
        s.onFeel = { felt.append("\($0):\($1)") }
        let heard = s.press(CGPoint(x: 50, y: 50)) + s.release(CGPoint(x: 50, y: 50))
        XCTAssertEqual(heard, ["go:go"], "the app hears only its own")
        XCTAssertEqual(felt, ["teqli-buzz:oops", "teqli-sound:oops"])
        let wav = try XCTUnwrap(Feel.wav("oops"))
        XCTAssertEqual(String(decoding: wav.prefix(4), as: UTF8.self), "RIFF")
        Feel.play("oops"); Feel.buzz("oops") // safe anywhere, even without a speaker
    }

    func testABadFileSaysWhy() {
        XCTAssertThrowsError(try TeqliScene(json: Data("{\"format\":\"nope\"}".utf8))) { XCTAssertFalse($0.localizedDescription.isEmpty) }
    }
    func testOddValuesAreSafe() throws {
        let json = #"{"format":"teq","formatVersion":"0.0.4","board":{"id":"b","width":100,"height":100},"nodes":[{"id":"a","type":"path","look":{"x":1,"y":1,"width":10,"height":10,"path":"L 3 3 C 1","fill":"red","dash":[0],"gradient":{"stops":7},"shadow":{},"blur":-4,"textPath":"M0 0","text":"x"}}]}"#
        _ = picture(try TeqliScene(json: Data(json.utf8)))
    }

    #if os(macOS)
    /// In a window that is never put on screen.
    @MainActor func testTheSwiftUIViewPlaysAndHearsAPress() throws {
        let controller = TeqliController(), data = try Data(contentsOf: Self.examples.appendingPathComponent("like-button.teq.json"))
        var heard = [String]()
        let host = NSHostingView(rootView: TeqliView(data: data, controller: controller) { heard.append($0) }.aspectRatio(400 / 300, contentMode: .fit))
        host.frame = CGRect(x: 0, y: 0, width: 400, height: 300)
        let window = NSWindow(contentRect: host.frame, styleMask: .borderless, backing: .buffered, defer: true)
        window.isReleasedWhenClosed = false
        window.contentView = host
        host.layoutSubtreeIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.2))
        let scene = try XCTUnwrap(controller.scene)
        func find(_ v: NSView) -> TeqliCanvas? { v as? TeqliCanvas ?? v.subviews.lazy.compactMap(find).first }
        let canvas = try XCTUnwrap(find(host))
        XCTAssertEqual(canvas.bounds.width, 400, accuracy: 1)
        canvas.mouseDown(with: NSEvent.mouseEvent(with: .leftMouseDown, location: CGPoint(x: 200, y: 150), modifierFlags: [], timestamp: 0, windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!)
        RunLoop.main.run(until: Date().addingTimeInterval(0.6))
        XCTAssertEqual(heard, ["heart:liked"])
        XCTAssertEqual(scene.state(scene.nodeIndex("heart")!), "on")
    }
    #endif
}
