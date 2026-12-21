// What a design has to type in, the numbers it shows as words, and what it tells TalkBack.
// Worked out as in bindings/web/player.js: see "Fields" in spec/README.md. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.graphics.Color
import android.graphics.Matrix
import android.graphics.RectF
import org.json.JSONObject
import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.regex.PatternSyntaxException
import kotlin.math.*

private fun grouped(digits: String) = digits.reversed().chunked(3).joinToString(",").reversed()
private fun JSONObject.whole(key: String) = num(key).coerceIn(0f, 1e6f).toInt()

/** What a node with `counts` shows for the input's value: before + number + after. */
internal fun countText(c: JSONObject, value: Double): String {
    if (c.text("as") == "time") {
        val n = (if (value.isFinite()) value else 0.0) * ((c.opt("times") as? Number)?.toDouble() ?: 100.0)
        val all = min(1e12, floor(abs(n) + 1e-9)).toLong()
        val h = all / 3600; val m = all / 60 % 60; val s = (all % 60).toString().padStart(2, '0')
        return (c.text("before") ?: "") + (if (n < 0 && all > 0) "-" else "") + (if (h > 0) "$h:" + m.toString().padStart(2, '0') else "$m") + ":" + s + (c.text("after") ?: "")
    }
    val places = min(6, c.whole("places"))
    val n = (if (value.isFinite()) value else 0.0) * ((c.opt("times") as? Number)?.toDouble() ?: 100.0)
    val digits = min(1e15, floor(abs(n) * 10.0.pow(places) + 0.5)).toLong().toString()
    val all = digits.padStart(places + 1, '0')
    return (c.text("before") ?: "") + (if (n < 0 && digits != "0") "-" else "") + grouped(all.dropLast(places)) + (if (places > 0) "." + all.takeLast(places) else "") + (c.text("after") ?: "%")
}

/** A node to type in, and what has been typed. */
internal class Field(val i: Int, node: JSONObject, val def: JSONObject) {
    val id = node.text("id") ?: ""
    val kind = def.text("kind") ?: "text"
    val hint = def.text("hint") ?: node.obj("look").text("text") ?: ""
    val label = listOf(def.text("label"), hint, node.text("name")).firstOrNull { !it.isNullOrEmpty() } ?: id
    var value = plain(def.text("value") ?: "")
        internal set
    var wrong = false
        internal set
    var focused = false
        internal set
    /** A control shows what is typed. Without one, the drawing does. */
    var controlled = false
    var over = emptyList<Int>()
    val isNumber get() = kind == "number" || kind == "amount"

    /** The value for what was typed or pasted: plain digits for an amount, whatever it looked like. */
    fun plain(typed: String): String {
        val max = def.whole("max").takeIf { it > 0 } ?: Int.MAX_VALUE
        if (kind == "date") return typed.takeIf { t -> date().run { parse(t, ParsePosition(0))?.let { format(it) } } == t } ?: ""
        var v = typed
        if (isNumber || kind == "code" || kind == "phone") v = v.map { if (it in '\u0660'..'\u0669' || it in '\u06F0'..'\u06F9') '0' + Character.digit(it, 10) else it }.joinToString("")
        if (kind == "code") v = v.filterNot { it.isWhitespace() }
        if (!isNumber) return v.take(max)
        val minus = if (kind == "number" && v.trim().startsWith("-")) "-" else ""
        var left = max
        v = v.filter { it == '.' || (it in '0'..'9' && left-- > 0) }
        val start = v.substringBefore('.').let { s -> s.trimStart('0').ifEmpty { s.take(1) } }
        return minus + if ('.' in v) start.ifEmpty { "0" } + "." + v.substringAfter('.').replace(".", "") else start
    }
    private fun date() = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("UTC"); isLenient = false }

    /** What the field shows: an amount gets its currency and thousands separators. */
    fun shown(v: String = value) = if (kind != "amount" || v.isEmpty()) v else (def.text("currency") ?: "") + grouped(v.substringBefore('.')) + if ('.' in v) "." + v.substringAfter('.') else ""

    /** Whether it's all right. Empty is, unless the field is required. */
    val fits: Boolean get() {
        if (value.isBlank()) return def.opt("required") != true
        val ok = when (kind) {
            "email" -> EMAIL.matches(value)
            "number", "amount" -> NUMBER.matches(value)
            "phone" -> PHONE.matches(value) && value.count { it.isDigit() } in 5..15
            "code" -> def.whole("max").let { it == 0 || value.length == it }
            else -> true
        }
        // A pattern nobody can read can't be failed.
        return ok && (def.text("pattern")?.takeIf { it.isNotEmpty() }?.let { try { Regex(it).matches(value) } catch (_: PatternSyntaxException) { true } } ?: true)
    }

    class Edit(val text: String, val caret: Int, val value: String)
    /** What the text should become after an edit that left it as [typed], and where the caret goes. */
    fun retype(typed: String, caret: Int): Edit {
        var raw = typed
        // On many keyboards the decimal key is a comma.
        if (isNumber && caret in 1..raw.length && raw.length == shown().length + 1 && '.' !in value && raw[caret - 1] == ',') raw = raw.replaceRange(caret - 1, caret, ".")
        val v = plain(raw)
        val text = shown(v)
        if (!isNumber || text == raw) return Edit(text, min(caret, text.length), v)
        // The same digits stay to the left of the caret.
        fun counts(c: Char) = c.isDigit() || c == '.' || c == '-'
        var left = raw.take(caret).count(::counts)
        var at = if (kind == "amount" && text.isNotEmpty()) (def.text("currency") ?: "").length else 0
        while (left > 0 && at < text.length) if (counts(text[at++])) left--
        return Edit(text, at, v)
    }
    private companion object {
        val EMAIL = Regex("""[^\s@]+@[^\s@]+\.[^\s@.]{2,}""")
        val NUMBER = Regex("""-?\d+(\.\d+)?""")
        val PHONE = Regex("""\+?[\d\s().-]+""")
    }
}

/** What a node is to TalkBack. */
internal class Part(val i: Int, val access: JSONObject, val role: String, val label: String, val press: Boolean, val slides: String?) {
    val value get() = access.text("value") ?: slides
    /** It can be dragged to a place: it's worked like a slider, whatever it's called. */
    val steps get() = slides != null

    companion object {
        fun of(i: Int, n: JSONObject): Part? {
            val access = n.obj("access")
            val press = n.obj("behavior").optJSONArray("rules").objects().any { it.obj("when").has("press") }
            val slides = n.obj("drag").text("input")
            val asked = access.text("role") ?: ""
            if (asked == "none" || n.optJSONObject("field") != null) return null
            val role = asked.ifEmpty { if (press) "button" else if (slides != null) "slider" else if (access.has("value")) "progress" else if (access.has("label")) "group" else return null }
            val label = listOf(access.text("label"), n.obj("look").text("text"), n.text("name"), n.text("id")).firstOrNull { !it.isNullOrEmpty() } ?: ""
            return Part(i, access, role, label, press, slides)
        }
    }
}

/** The fields of a scene, and the rest of what isn't in the core. */
internal class Form(private val scene: TeqliScene) {
    private val nodes = scene.nodes
    private val looks = nodes.map { it.obj("look") }
    private val at = nodes.withIndex().reversed().associate { (i, n) -> n.text("id") to i }
    private val parents = nodes.map { at[it.obj("rig").text("parent") ?: return@map null] }
    private val masks = nodes.mapNotNull { n -> n.text("mask")?.let { at[it] } }.toSet()
    private val counts = nodes.map { it.optJSONObject("counts") }
    val fields = nodes.mapIndexedNotNull { i, n -> n.optJSONObject("field")?.takeIf { i !in masks }?.let { Field(i, n, it) } }
    val parts = nodes.mapIndexedNotNull { i, n -> Part.of(i, n) }
    private val typing = fields.associateBy { it.i }
    /** Documents with something to drag or scroll let the page around them scroll from everywhere else. */
    val drags = nodes.any { it.optJSONObject("drag") != null || it.optString("scroll").isNotEmpty() }
    /** Events waiting to be heard, and the field that wants the focus after a check. */
    val said = mutableListOf<String>()
    var goTo: Field? = null
    private val was = HashMap<Int, Double>()
    private val showed = HashSet<Int>()
    private var listened = false

    init {
        // What may lie on top of a field: things that stop presses, and things you can't see through.
        for (f in fields) {
            f.over = nodes.indices.filter { j ->
                val type = nodes[j].text("type")
                j > f.i && !attached(j, f.i) && j !in masks && (nodes[j].opt("stops") == true || (type != "group" && type != "text" && listOf("fill", "gradient", "image").any { looks[j].has(it) }))
            }
            tell(f)
        }
    }

    private fun attached(i: Int, to: Int): Boolean {
        var at: Int? = i
        var depth = 0
        while (at != null && depth++ <= nodes.size) { if (at == to) return true; at = parents[at] }
        return false
    }
    fun field(id: String) = fields.firstOrNull { it.id == id }

    // ---- typing

    fun type(f: Field, value: String, quietly: Boolean = false) {
        if (value == f.value) return
        f.value = value
        if (f.wrong && f.fits) f.wrong = false
        if (!quietly) said += "${f.id}:changed"
        tell(f)
    }
    fun focus(f: Field, on: Boolean) {
        if (on == f.focused) return
        f.focused = on
        if (!on) f.wrong = !f.fits
        tell(f)
    }
    private fun tell(f: Field) { scene.setInput("${f.id}.focused", f.focused); scene.setInput("${f.id}.filled", f.value.isNotEmpty()); scene.setInput("${f.id}.wrong", f.wrong) }

    /** Check every field that shows. Marks the wrong ones; the first of them gets the focus. */
    fun check(): Boolean {
        goTo = null
        for (f in fields) {
            f.wrong = !isOff(f) && shows(f.i) && !f.fits
            if (f.wrong && goTo == null) goTo = f
            tell(f)
        }
        return goTo == null
    }
    fun isOff(f: Field) = (scene.input("${f.id}.off") ?: 0.0) != 0.0
    /** A password shows what is typed while its `.shown` input is on. */
    fun isShown(f: Field) = f.kind == "password" && (scene.input("${f.id}.shown") ?: 0.0) != 0.0
    private fun shows(i: Int) = scene.node(i).opacity >= UNSEEN

    /** The part of a field's box that can be seen, around its centre, or null when it's faded, covered or cut away. */
    fun place(f: Field): RectF? {
        val v = scene.node(f.i)
        if (v.opacity < UNSEEN) return null
        fun box(j: Int) = looks[j].let { RectF(-it.num("width") / 2, -it.num("height") / 2, it.num("width") / 2, it.num("height") / 2) }
        fun drawn(j: Int) = box(j).also { scene.node(j).matrix().mapRect(it) }
        val me = drawn(f.i)
        if (f.over.any { j ->
                val o = scene.node(j)
                o.opacity >= UNSEEN && if (nodes[j].opt("stops") == true) RectF.intersects(drawn(j), me)
                else o.opacity * (if (looks[j].has("gradient") || looks[j].has("image")) 1f else Color.alpha(o.fill) / 255f) > 0.9f && drawn(j).contains(me)
            }) return null
        val cut = box(f.i)
        val back = Matrix()
        if (!v.matrix().invert(back)) return null
        for (j in scene.drawing.clippers[f.i]) if (!cut.intersect(drawn(j).also { back.mapRect(it) })) return null
        return cut
    }

    // ---- words the drawing shows instead of the design's own

    /** [typed]: it goes in a box it may not fit. [long]: on lines from the top. */
    data class Words(val text: String, val color: String? = null, val typed: Boolean = false, val long: Boolean = false)
    fun words(i: Int): Words? {
        counts[i]?.let { return Words(countText(it, scene.input(it.text("input") ?: "") ?: 0.0)) }
        val f = typing[i] ?: return null
        // Hints without a colour of their own get the text's, at 55%.
        if (f.value.isEmpty()) return Words(f.hint, f.def.text("hintColor") ?: ((looks[i].text("textColor") ?: "#1D1B29").take(7) + "8C"), f.hint != looks[i].text("text") || f.kind == "long", f.kind == "long")
        if (f.controlled) return Words("", typed = true)
        return Words(if (f.kind == "password" && !isShown(f)) "\u2022".repeat(f.value.length) else f.shown(), typed = true, long = f.kind == "long")
    }

    // ---- TalkBack

    /** The parts that can be reached now, in order: only those of a dialog while one is open. */
    fun reachable(): List<Part> {
        val (open, shut) = parts.filter { it.role == "dialog" }.partition { shows(it.i) }
        return parts.filter { p -> !scene.isHidden(p.i) && (shows(p.i) || p.press) && shut.none { attached(p.i, it.i) } && (open.isEmpty() || attached(p.i, open.last().i)) }
    }
    fun label(p: Part) = if (p.access.has("label") || counts[p.i] == null) p.label else words(p.i)!!.text
    fun isOn(p: Part): Boolean? = p.access.text("checked")?.let { scene.input(it) }?.let { v -> (p.access.opt("is") as? Number)?.let { it.toDouble() == v } ?: (v != 0.0) }
    fun isOff(p: Part): Boolean = (p.access.text("off")?.let { scene.input(it) } ?: 0.0) != 0.0
    private fun says(p: Part, v: Double) = p.access.obj("says").text(if (v == floor(v) && abs(v) < 1e9) v.toLong().toString() else v.toString())
    fun amount(p: Part): Float? = p.value?.takeIf { p.role == "progress" || p.role == "slider" || p.steps }?.let { scene.input(it) }?.coerceIn(0.0, 1.0)?.toFloat()
    fun valueText(p: Part): String? = p.value?.let { scene.input(it) }?.let { says(p, it) } ?: amount(p)?.let { "${(it * 100).roundToInt()}%" }

    /** What should be read out since the last time: numbers with words of their own, and alerts that came up. */
    fun news(): List<String> {
        val out = mutableListOf<String>()
        for (p in parts) {
            val seen = shows(p.i) && !scene.isHidden(p.i)
            if (p.access.has("says")) p.value?.let { scene.input(it) }?.let { v -> if (was.put(p.i, v) != v && listened && seen) says(p, v)?.let { out += it } }
            if (p.role == "alert" || p.role == "status") { if (!seen) showed -= p.i else if (showed.add(p.i) && listened) out += label(p) }
        }
        listened = true
        return out
    }
    fun stops(p: Part) = nodes[p.i].obj("drag").whole("steps")
    /** Put a slider somewhere from 0 to 1, on its nearest stop. */
    fun slide(p: Part, to: Float) {
        val id = p.slides?.takeIf { !isOff(p) } ?: return
        val gaps = stops(p) - 1
        val v = to.coerceIn(0f, 1f).toDouble().let { if (gaps > 0) (it * gaps).roundToInt().toDouble() / gaps else (it * 1e6).roundToInt() / 1e6 }
        if (v == scene.input(id)) return
        scene.setInput(id, v)
        said += "${nodes[p.i].text("id")}:dropped"
    }

    companion object {
        const val CHECK = "teqli-check"
        const val UNSEEN = 0.02f // fainter than this counts as not there
    }
}
