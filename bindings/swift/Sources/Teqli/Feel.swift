// Buzzes and small sounds, for designs that turn them on. MIT OR Apache-2.0.
import AudioToolbox
import Foundation
#if canImport(UIKit)
import UIKit
#endif

/// The phone's own taps for the buzz. The sounds are a few quiet notes made here and played as system sounds:
/// they mix with what is playing, follow the ringer volume and are silent when the phone is.
public enum Feel {
    public static let buzz = "teqli-buzz"
    public static let sound = "teqli-sound"

    /// (pitch, start, length): in hertz and seconds. The same notes as the web player's.
    static let notes: [String: [(Double, Double, Double)]] = [
        "tap": [(1100, 0, 0.03)], "tick": [(1900, 0, 0.018)],
        "done": [(660, 0, 0.07), (990, 0.07, 0.11)], "oops": [(330, 0, 0.09), (247, 0.1, 0.13)], "firm": [(140, 0, 0.07)],
    ]
    static let rate = 44_100

    @MainActor public static func buzz(_ kind: String) {
        #if os(iOS)
        switch kind {
        case "tick": UISelectionFeedbackGenerator().selectionChanged()
        case "done": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "oops": UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "firm": UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
        #endif
    }

    /// The sound as samples: each note rises fast and fades.
    static func samples(_ kind: String) -> [Int16]? {
        guard let list = notes[kind] else { return nil }
        let end = list.map { $0.1 + $0.2 }.max()! + 0.02
        var out = [Double](repeating: 0, count: Int(end * Double(rate)))
        for (pitch, at, long) in list {
            let from = Int(at * Double(rate))
            for i in 0..<Int(long * Double(rate)) where from + i < out.count {
                let t = Double(i) / Double(rate), level = 0.08 * min(1, t / 0.005) * exp(-6 * t / long)
                var wave = sin(2 * .pi * pitch * t)
                if kind == "firm" { wave = wave * 0.8 + 0.2 * sin(6 * .pi * pitch * t) }
                out[from + i] += level * wave
            }
        }
        return out.map { Int16(max(-1, min(1, $0)) * 32767) }
    }

    /// A WAV file of the sound.
    static func wav(_ kind: String) -> Data? {
        guard let pcm = samples(kind) else { return nil }
        var d = Data()
        func put<T: FixedWidthInteger>(_ v: T) { withUnsafeBytes(of: v.littleEndian) { d.append(contentsOf: $0) } }
        d.append(contentsOf: Array("RIFF".utf8)); put(UInt32(36 + pcm.count * 2)); d.append(contentsOf: Array("WAVEfmt ".utf8))
        put(UInt32(16)); put(UInt16(1)); put(UInt16(1)); put(UInt32(rate)); put(UInt32(rate * 2)); put(UInt16(2)); put(UInt16(16))
        d.append(contentsOf: Array("data".utf8)); put(UInt32(pcm.count * 2))
        for s in pcm { put(s) }
        return d
    }

    nonisolated(unsafe) private static var made: [String: SystemSoundID] = [:]
    @MainActor public static func play(_ kind: String) {
        if made[kind] == nil, let data = wav(kind) {
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("teqli-\(kind).wav")
            var id: SystemSoundID = 0
            if (try? data.write(to: url)) != nil, AudioServicesCreateSystemSoundID(url as CFURL, &id) == noErr { made[kind] = id }
        }
        if let id = made[kind] { AudioServicesPlaySystemSound(id) }
    }
}
