import Foundation

/// Words that write themselves in. Matches `writtenCuts` in bindings/web/player.js.
enum Writing {
    /// Where each line is cut, in UTF-16 units, when `w` (0 to 1) of the words show: a letter at a time,
    /// or with `by` "words" a word at a time. Spaces come free.
    static func cuts(_ lines: [String], _ w: Double, _ by: String?) -> [Int] {
        let words = by == "words"
        let units = lines.reduce(0) { all, l in all + (words ? l.split(whereSeparator: { $0.isWhitespace }).count : l.unicodeScalars.filter { !CharacterSet.whitespacesAndNewlines.contains($0) }.count) }
        var left = words ? Int((w * Double(units) + 1e-6).rounded(.down)) : Int((w * Double(units)).rounded())
        return lines.map { l in
            var cut = 0, at = 0, inWord = false
            for u in l.unicodeScalars {
                let space = CharacterSet.whitespacesAndNewlines.contains(u)
                if words {
                    if !space && !inWord { if left <= 0 { break }; left -= 1 }
                    inWord = !space
                } else if !space { if left <= 0 { break }; left -= 1 }
                at += u.utf16.count
                if !space { cut = at } else if !words { cut = at }
            }
            return cut
        }
    }
}
