package com.teqpace.teqli

/** Words that write themselves in. Matches `writtenCuts` in bindings/web/player.js. */
internal object Writing {
    /** Where each line is cut when [w] (0 to 1) of the words show, a letter or (with [by] "words") a word at a time. Spaces come free. */
    fun cuts(lines: List<String>, w: Float, by: String?): List<Int> {
        val words = Regex("\\S+")
        var left = if (by == "words") kotlin.math.floor(w * lines.sumOf { words.findAll(it).count() } + 1e-6f).toInt()
        else Math.round(w * lines.sumOf { l -> l.codePoints().filter { !Character.isWhitespace(it) }.count().toInt() })
        return lines.map { l ->
            var cut = 0
            if (by == "words") {
                for (m in words.findAll(l)) { if (left <= 0) break; left--; cut = m.range.last + 1 }
            } else {
                var at = 0
                while (at < l.length) {
                    val cp = l.codePointAt(at)
                    if (!Character.isWhitespace(cp)) { if (left <= 0) break; left-- }
                    at += Character.charCount(cp)
                    cut = at
                }
            }
            cut
        }
    }
}
