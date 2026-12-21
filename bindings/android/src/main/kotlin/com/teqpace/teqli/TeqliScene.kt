// Teqli for Android: the core's C ABI (bindings/ffi/include/teqli.h), made safe. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File

internal object Native {
    init { System.loadLibrary("teqli_android") }
    external fun load(json: ByteArray): Long
    external fun error(): ByteArray
    external fun free(h: Long)
    external fun step(h: Long, dt: Float): Boolean
    external fun advance(h: Long, steps: Int)
    external fun pointer(h: Long, x: Float, y: Float, here: Boolean)
    external fun press(h: Long, x: Float, y: Float)
    external fun release(h: Long, x: Float, y: Float)
    external fun draggable(h: Long, x: Float, y: Float): Int
    external fun dragged(h: Long): Int
    external fun hidden(h: Long, i: Int): Boolean
    external fun value(h: Long, id: ByteArray): Double
    external fun input(h: Long, id: ByteArray, v: Double): Boolean
    external fun play(h: Long, id: ByteArray): Boolean
    external fun stop(h: Long, id: ByteArray): Boolean
    external fun index(h: Long, id: ByteArray): Int
    external fun count(h: Long): Int
    external fun stride(): Int
    external fun output(h: Long, into: FloatArray)
    external fun event(h: Long): ByteArray?
    external fun state(h: Long, i: Int): ByteArray
}

/** A `.teq` file the engine wouldn't open, with its reason. */
class TeqliException(message: String) : Exception(message)

/**
 * A running design. Use it from one thread at a time, and [close] it when done.
 * With [dark], the design's dark colours are used where it has them. Fonts inside the
 * design need [cache], a folder to unpack them in.
 */
class TeqliScene(json: String, dark: Boolean = false, internal val cache: File? = null) : AutoCloseable {
    val document: JSONObject = try { JSONObject(json) } catch (e: JSONException) { throw TeqliException(e.message ?: "not JSON") }
    private var h: Long
    val nodeCount: Int
    val width: Float get() = document.obj("board").num("width")
    val height: Float get() = document.obj("board").num("height")
    /** How tall what shows is: less than [height] when the screen scrolls. */
    val shown: Float get() = document.obj("board").num("scroll").takeIf { it > 0 && it < height } ?: height
    internal val nodes: List<JSONObject>
    private val stride = Native.stride()
    private val live: FloatArray
    internal val drawing by lazy { Drawing(this) }
    internal val form: Form

    init {
        val themed = dark && document.has("tokens")
        if (themed) darken(document)
        // Pressing a link with `check` checks the fields: the core runs it as a reaction that tells us.
        val checks = document.optJSONArray("nodes").objects().filter { it.obj("link").opt("check") == true }
        checks.forEach { n ->
            val behavior = n.optJSONObject("behavior") ?: JSONObject().also { n.put("behavior", it) }
            val rules = behavior.optJSONArray("rules") ?: JSONArray().also { behavior.put("rules", it) }
            rules.put(JSONObject("""{"when":{"press":true},"then":[{"emit":"${Form.CHECK}"}]}"""))
        }
        h = Native.load((if (themed || checks.isNotEmpty()) document.toString() else json).toByteArray())
        if (h == 0L) throw TeqliException(String(Native.error()))
        nodeCount = Native.count(h)
        nodes = document.optJSONArray("nodes").objects()
        live = FloatArray(nodeCount * stride)
        form = Form(this) // its fields say at once which of them are filled in
    }

    /** A key is a look property, or "states.<state>.<property>" for the look of one state. */
    private fun darken(doc: JSONObject) {
        val values = doc.optJSONArray("tokens").objects().associate { it.optString("id") to (it.opt("dark") ?: it.opt("value")) }
        fun put(to: JSONObject?, from: JSONObject?, states: JSONObject? = null, field: JSONObject? = null) = from?.keys()?.forEach { k ->
            // The editor follows these itself: what they stand for has no dark version of its own.
            val v = values[from.optString(k)]?.takeIf { k !in EDITOR_ONLY && (it !is JSONObject || k == "shadow") } ?: return@forEach
            if (k == "hintColor") field?.put(k, v)
            else if (!k.startsWith("states.")) to?.put(k, v)
            else if (k.lastIndexOf('.') > 6) states?.optJSONObject(k.substring(7, k.lastIndexOf('.')))?.put(k.substringAfterLast('.'), v)
        }
        doc.optJSONObject("board")?.let { put(it, it.optJSONObject("tokens")) }
        doc.optJSONArray("nodes").objects().forEach { put(it.optJSONObject("look"), it.optJSONObject("tokens"), it.optJSONObject("states"), it.optJSONObject("field")) }
    }
    private companion object { val EDITOR_ONLY = setOf("words", "sides", "ends", "gap") }

    /** Advance by [dt] seconds. False once everything has settled. */
    fun step(dt: Float): Boolean = h != 0L && Native.step(h, dt)
    /** Run exactly this many steps of 1/120 second. */
    fun advance(steps: Int) { if (h != 0L) Native.advance(h, steps) }
    fun setPointer(x: Float, y: Float, present: Boolean = true) { if (h != 0L) Native.pointer(h, x, y, present) }
    /** A press. Returns the events it caused, as "nodeId:event". */
    fun press(x: Float, y: Float): List<String> { if (h != 0L) Native.press(h, x, y); return events() }
    /** The press ended. Lets go of what was dragged; call it once for every [press]. Returns the events it caused. */
    fun release(x: Float, y: Float): List<String> { if (h != 0L) Native.release(h, x, y); return events() }
    /** The node a press here would pick up, or -1. */
    fun draggableAt(x: Float, y: Float): Int = if (h == 0L) -1 else Native.draggable(h, x, y)
    /** The node being dragged now, or -1. */
    val dragged: Int get() = if (h == 0L) -1 else Native.dragged(h)
    /** Whether a node has faded out, so it can't be pressed. */
    fun isHidden(node: Int): Boolean = h != 0L && Native.hidden(h, node)
    /** Told of each buzz ([Feel.BUZZ]) and sound ([Feel.SOUND]) the design asks for. [TeqliView] makes them. */
    var onFeel: ((String, String) -> Unit)? = null
    /** The events waiting since the last call. Rules can send them between presses. */
    fun events(): List<String> {
        if (h == 0L) return emptyList()
        val (checks, all) = generateSequence { Native.event(h)?.let { String(it) } }.toList().partition { it.endsWith(":" + Form.CHECK) }
        if (checks.isNotEmpty()) form.check()
        // Buzzes and sounds go to the view, not the app.
        val (felt, heard) = all.partition { it.startsWith(Feel.BUZZ + ":") || it.startsWith(Feel.SOUND + ":") }
        felt.forEach { onFeel?.invoke(it.substringBefore(':'), it.substringAfter(':')) }
        return (heard + form.said).also { form.said.clear() }
    }
    /** An input's value now, whether the app or the design set it. Booleans are 0 or 1; null if there is no such input. */
    fun input(id: String): Double? = if (h == 0L) null else Native.value(h, id.toByteArray()).takeIf { !it.isNaN() }

    /** What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31". */
    fun value(id: String): String? = form.field(id)?.value
    /** Put text into a field. False if there is no such field. Sends no event. */
    fun setValue(id: String, text: String): Boolean { val f = form.field(id) ?: return false; form.type(f, f.plain(text), quietly = true); return true }
    /** What every field holds, by node id. */
    fun values(): Map<String, String> = form.fields.associate { it.id to it.value }
    /** Check every field that shows: marks the wrong ones and returns whether all are fine. In a view, the first wrong one gets the focus. */
    fun check(): Boolean = form.check()
    fun setInput(id: String, value: Number): Boolean = h != 0L && Native.input(h, id.toByteArray(), value.toDouble())
    fun setInput(id: String, value: Boolean): Boolean = setInput(id, if (value) 1 else 0)
    fun play(timeline: String): Boolean = h != 0L && Native.play(h, timeline.toByteArray())
    fun stop(timeline: String): Boolean = h != 0L && Native.stop(h, timeline.toByteArray())
    /** Index of a node, or -1. */
    fun nodeIndex(id: String): Int = if (h == 0L) -1 else Native.index(h, id.toByteArray())
    fun state(node: Int): String = if (h == 0L) "" else String(Native.state(h, node))

    /** One node's live values, as the core worked them out. */
    fun node(i: Int): TeqliNode { if (h != 0L) Native.output(h, live); return TeqliNode(live, i * stride) }
    internal fun liveNodes(): List<TeqliNode> { if (h != 0L) Native.output(h, live); return List(nodeCount) { TeqliNode(live, it * stride) } }

    /** Draw it as it is now, in board units. [scale] is how many pixels one of them covers. */
    fun draw(canvas: Canvas, scale: Float = 2f) { if (h != 0L) drawing.paint(canvas, scale) }

    override fun close() { if (h != 0L) Native.free(h); h = 0L }
}

class TeqliNode internal constructor(f: FloatArray, at: Int) {
    val x = f[at]; val y = f[at + 1]; val scaleX = f[at + 2]; val scaleY = f[at + 3]
    /** In radians. */
    val rotation = f[at + 4]
    val lookX = f[at + 5]; val lookY = f[at + 6]; val blink = f[at + 7]; val interest = f[at + 8]
    val awake = f[at + 9] != 0f
    /** Includes the opacity of everything it's attached to. */
    val opacity = f[at + 10]
    val fill = color(f, at + 11); val stroke = color(f, at + 15); val textColor = color(f, at + 19)
    /** How much of the words show, 0 to 1. */
    val write = f.getOrElse(at + 23) { 1f }.coerceIn(0f, 1f)

    internal fun matrix() = Matrix().apply { setScale(scaleX, scaleY); postRotate(Math.toDegrees(rotation.toDouble()).toFloat()); postTranslate(x, y) }
    private fun color(f: FloatArray, i: Int): Int {
        fun c(j: Int) = (f[i + j].coerceIn(0f, 1f) * 255 + 0.5f).toInt()
        return Color.argb(c(3), c(0), c(1), c(2))
    }
}

// ---- reading a document ---------------------------------------------------------
// Nothing in a file can be trusted to be the type it should be.

internal fun JSONObject.num(key: String, or: Float = 0f): Float = number(opt(key), or)
internal fun number(v: Any?, or: Float = 0f): Float = (v as? Number)?.toFloat()?.takeIf { it.isFinite() } ?: or
internal fun JSONObject.obj(key: String): JSONObject = optJSONObject(key) ?: JSONObject()
internal fun JSONObject.text(key: String): String? = opt(key) as? String
internal fun JSONArray?.items(): List<Any?> = if (this == null) emptyList() else List(length()) { opt(it) }
internal fun JSONArray?.objects(): List<JSONObject> = items().filterIsInstance<JSONObject>()
/** `#RRGGBB` or `#RRGGBBAA`. */
internal fun hex(v: Any?, or: Int = Color.BLACK): Int {
    val s = v as? String ?: return or
    if (s.firstOrNull() != '#' || (s.length != 7 && s.length != 9)) return or
    val n = s.substring(1).toLongOrNull(16) ?: return or
    return if (s.length == 7) (0xFF000000L or n).toInt() else (((n and 0xFF) shl 24) or (n shr 8)).toInt()
}
