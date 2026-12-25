// Draws any .teq v0 document on an Android canvas. Matches shapeSvg in bindings/web/player.js
// and bindings/flutter/lib/src/paint.dart. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.graphics.*
import android.os.Build
import android.text.StaticLayout
import android.text.TextPaint
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.BreakIterator
import kotlin.math.*

/** Everything a scene needs besides its live numbers: pictures, outlines, fonts. */
internal class Drawing(private val scene: TeqliScene) {
    private val nodes = scene.nodes
    private val looks = nodes.map { it.obj("look") }
    private val types = nodes.map { it.text("type") ?: "" }
    internal val hidden: Set<Int>
    internal val clippers: List<List<Int>>
    private val outlines = HashMap<String, Path>()
    private val images = HashMap<String, Bitmap>()
    private val fonts = HashMap<String, MutableList<Pair<Float, Typeface>>>()
    private class Kept(val key: List<Any>, val image: Bitmap?, val box: RectF)
    private val softened = HashMap<Int, Kept>()
    private val shadows = HashMap<Int, Kept>()
    private val more = HashMap<String, Kept>()
    private val smooth = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)

    init {
        val at = nodes.withIndex().reversed().associate { (i, n) -> n.text("id") to i }
        fun index(v: Any?) = (v as? String)?.let { at[it] }
        hidden = nodes.mapNotNull { index(it.opt("mask")) }.toSet()
        clippers = nodes.indices.map { i ->
            val out = LinkedHashSet<Int>()
            var j: Int? = i
            var depth = 0
            while (j != null && depth++ <= nodes.size) {
                if (j != i && nodes[j].opt("clip") == true) out += j
                index(nodes[j].opt("mask"))?.let { if (it != i) out += it }
                j = index(nodes[j].obj("rig").opt("parent"))
            }
            out.toList().asReversed()
        }
        val assets = scene.document.obj("assets")
        for (id in assets.keys()) decode(assets.obj(id))?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }?.let { images[id] = it }
        for (f in scene.document.optJSONArray("fonts").objects()) {
            val family = f.text("family") ?: continue
            typeface(decode(f) ?: continue)?.let { fonts.getOrPut(family) { mutableListOf() } += f.num("weight", 400f) to it }
        }
    }
    private fun decode(o: JSONObject) = try { Base64.decode(o.text("data") ?: "", Base64.DEFAULT).takeIf { it.isNotEmpty() } } catch (_: IllegalArgumentException) { null }
    private fun typeface(data: ByteArray): Typeface? {
        val file = try { File.createTempFile("teqli", ".font", scene.cache ?: return null) } catch (_: java.io.IOException) { return null }
        return try { file.writeBytes(data); Typeface.createFromFile(file) } catch (_: Exception) { null } finally { file.delete() }
    }

    // ---- the whole board -----------------------------------------------------------

    fun paint(c: Canvas, scale: Float) {
        val board = scene.document.obj("board")
        c.drawRect(0f, 0f, scene.width, scene.height, fill(hex(board.opt("background"), 0)))
        val live = scene.liveNodes()
        for (i in nodes.indices) one(c, i, live, scale, false)
    }

    private fun one(c: Canvas, i: Int, live: List<TeqliNode>, scale: Float, behind: Boolean) {
        val v = live[i]
        if (v.opacity <= 0 || types[i] == "group" || i in hidden) return
        val look = looks[i]
        val blend = look.text("blend")?.takeIf { it in BLENDS }
        val letters = clippers[i].filter { types[it] == "text" }
        val all = c.save()
        for (j in clippers[i]) if (j !in letters) c.clipPath(Path().also { shape(j).transform(live[j].matrix(), it) })
        // Frosted glass: what is behind, blurred, inside its shape. Glass behind glass is drawn plain.
        val soft = if (behind) 0f else look.num("backBlur").coerceIn(0f, 100f)
        if (soft > 0) frost(c, i, v, live, scale, soft)
        if (v.opacity < 1 || blend != null || letters.isNotEmpty()) {
            c.saveLayer(null, Paint().apply { alpha = (v.opacity * 255).roundToInt().coerceIn(0, 255); blend(this, blend) })
        }
        c.save()
        c.concat(v.matrix())
        withEffects(c, i, v, scale)
        c.restore()
        // Letters have no outline to clip to, so what is outside them is taken away instead.
        for (j in letters) {
            val s = c.saveLayer(null, Paint().apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN) })
            c.concat(live[j].matrix())
            text(c, looks[j], box(looks[j]), Color.BLACK)
            c.restoreToCount(s)
        }
        c.restoreToCount(all)
    }

    /** Everything before node i, drawn small, blurred, and shown inside its shape. Small is soft anyway. */
    private fun frost(c: Canvas, i: Int, v: TeqliNode, live: List<TeqliNode>, scale: Float, soft: Float) {
        val k = min(scale, max(3 / soft, 0.08f))
        val w = ceil(scene.width * k).toInt().coerceAtLeast(1)
        val h = ceil(scene.height * k).toInt().coerceAtLeast(1)
        val image = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val under = Canvas(image)
        under.scale(k, k)
        under.drawRect(0f, 0f, scene.width, scene.height, fill(hex(scene.document.obj("board").opt("background"), 0)))
        for (j in 0 until i) one(under, j, live, k, true)
        blur(image, soft * k)
        val s = c.save()
        c.clipPath(Path().also { shape(i).transform(v.matrix(), it) })
        c.drawBitmap(image, null, RectF(0f, 0f, w / k, h / k), Paint(smooth).apply { alpha = (v.opacity * 255).roundToInt().coerceIn(0, 255) })
        c.restoreToCount(s)
        image.recycle()
    }
    private fun fill(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }

    /** Before Android 10 only a few of these exist; the others are drawn plainly there. */
    private fun blend(p: Paint, name: String?) {
        if (name == null) return
        if (Build.VERSION.SDK_INT >= 29) p.blendMode = when (name) {
            "multiply" -> BlendMode.MULTIPLY; "screen" -> BlendMode.SCREEN; "overlay" -> BlendMode.OVERLAY; "darken" -> BlendMode.DARKEN
            "lighten" -> BlendMode.LIGHTEN; "color-dodge" -> BlendMode.COLOR_DODGE; "color-burn" -> BlendMode.COLOR_BURN; "hard-light" -> BlendMode.HARD_LIGHT
            "soft-light" -> BlendMode.SOFT_LIGHT; "difference" -> BlendMode.DIFFERENCE; "exclusion" -> BlendMode.EXCLUSION; "hue" -> BlendMode.HUE
            "saturation" -> BlendMode.SATURATION; "color" -> BlendMode.COLOR; else -> BlendMode.LUMINOSITY
        } else when (name) {
            // Android's old MULTIPLY loses what is behind a see-through part, so it is left out too.
            "screen" -> PorterDuff.Mode.SCREEN; "overlay" -> PorterDuff.Mode.OVERLAY; "darken" -> PorterDuff.Mode.DARKEN; "lighten" -> PorterDuff.Mode.LIGHTEN
            else -> null
        }?.let { p.xfermode = PorterDuffXfermode(it) }
    }

    // ---- shadow, blur and colours ------------------------------------------------------

    /** Blurred things are drawn once and kept, until one of their colours changes. */
    private fun withEffects(c: Canvas, i: Int, v: TeqliNode, scale: Float) {
        val look = looks[i]
        val blur = look.num("blur").coerceIn(0f, 200f)
        val adjust = adjustMatrix(look.optJSONObject("adjust"))
        val key = listOf<Any>(v.fill, v.stroke, v.textColor, scale, scene.form.words(i) ?: 0, v.write)
        // The other shadows, the first of them on top. `spread` grows what casts it, or shrinks it.
        val others = look.optJSONArray("shadows").objects().take(12)
        for (n in others.indices.reversed()) {
            val s = others[n]
            if (s.opt("inner") == true) continue
            val soft = hypot(s.num("blur").coerceIn(0f, 200f), blur)
            val grow = if (types[i] in OUTLINED) s.num("spread") else 0f
            val kept = more["$i $n"]?.takeIf { it.key == key } ?: filtered(i, v, scale, soft, null, key, abs(grow)) { b ->
                node(b, i, v)
                if (grow != 0f) b.drawPath(shape(i), fill(Color.BLACK).apply { style = Paint.Style.STROKE; strokeWidth = abs(grow) * 2; strokeJoin = Paint.Join.ROUND; if (grow < 0) xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) })
            }.also { more["$i $n"] = it }
            kept.image?.let { c.drawBitmap(it, null, RectF(kept.box).apply { offset(s.num("x"), s.num("y")) }, Paint(smooth).apply { colorFilter = PorterDuffColorFilter(hex(s.opt("color"), 0x66000000), PorterDuff.Mode.SRC_IN) }) }
        }
        look.optJSONObject("shadow")?.let { s ->
            val spread = hypot(s.num("blur").coerceIn(0f, 200f), blur)
            val kept = shadows[i]?.takeIf { it.key == key } ?: filtered(i, v, scale, spread, null, key).also { shadows[i] = it }
            val color = hex(s.opt("color"), 0x66000000)
            kept.image?.let { c.drawBitmap(it, null, RectF(kept.box).apply { offset(s.num("x"), s.num("y")) }, Paint(smooth).apply { colorFilter = PorterDuffColorFilter(color, PorterDuff.Mode.SRC_IN) }) }
        }
        if (blur == 0f) {
            if (adjust == null) return node(c, i, v)
            val s = c.saveLayer(null, Paint().apply { colorFilter = ColorMatrixColorFilter(adjust) })
            node(c, i, v)
            return c.restoreToCount(s)
        }
        val kept = softened[i]?.takeIf { it.key == key } ?: filtered(i, v, scale, blur, adjust, key).also { softened[i] = it }
        kept.image?.let { c.drawBitmap(it, null, kept.box, smooth) }
    }

    private fun filtered(i: Int, v: TeqliNode, scale: Float, sigma: Float, adjust: FloatArray?, key: List<Any>, room: Float = 0f, paint: ((Canvas) -> Unit)? = null): Kept {
        val look = looks[i]
        val edge = room + sigma * 3 + max(look.num("strokeWidth"), look.optJSONArray("strokes").objects().maxOfOrNull { it.num("width") } ?: 0f) * 2 + look.num("textStrokeWidth") * 2 + (if (look.text("text") != null) look.num("fontSize", 16f) * 2 else 0f) + 2
        val b = box(look).apply { inset(-edge, -edge) }
        // Something very soft has no detail to lose, so it is drawn small.
        val k = min(min(scale, if (sigma > 0) max(6 / sigma, 0.05f) else scale), 2048 / max(1f, max(b.width(), b.height())))
        val w = ceil(b.width() * k).toInt()
        val h = ceil(b.height() * k).toInt()
        if (w <= 0 || h <= 0) return Kept(key, null, b)
        val image = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val c = Canvas(image)
        c.scale(k, k)
        c.translate(-b.left, -b.top)
        if (adjust != null) c.saveLayer(null, Paint().apply { colorFilter = ColorMatrixColorFilter(adjust) })
        if (paint != null) paint(c) else node(c, i, v)
        if (adjust != null) c.restore()
        if (sigma > 0) blur(image, sigma * k)
        return Kept(key, image, RectF(b.left, b.top, b.left + w / k, b.top + h / k))
    }

    /** A true Gaussian, one way and then the other. Works on every Android. */
    private fun blur(image: Bitmap, sigma: Float) {
        val w = image.width
        val h = image.height
        val px = IntArray(w * h).also { image.getPixels(it, 0, w, 0, 0, w, h) }
        val reach = ceil(sigma * 3).toInt().coerceAtLeast(1)
        val kernel = FloatArray(reach * 2 + 1) { exp(-(it - reach).toFloat().pow(2) / (2 * sigma * sigma)) }
        val sum = kernel.sum()
        var from = FloatArray(w * h * 4)
        for (p in px.indices) { // colours weighted by how solid they are, so clear pixels add no black
            val a = (px[p] ushr 24) / 255f
            from[p * 4] = a * 255; from[p * 4 + 1] = (px[p] shr 16 and 255) * a; from[p * 4 + 2] = (px[p] shr 8 and 255) * a; from[p * 4 + 3] = (px[p] and 255) * a
        }
        for (across in listOf(true, false)) {
            val to = FloatArray(from.size)
            val long = if (across) w else h
            val step = if (across) 4 else w * 4
            for (row in 0 until if (across) h else w) {
                val start = if (across) row * w * 4 else row * 4
                for (q in 0 until long) for (r in max(-reach, -q)..min(reach, long - 1 - q)) {
                    val m = kernel[r + reach] / sum
                    val a = start + (q + r) * step
                    val o = start + q * step
                    to[o] += from[a] * m; to[o + 1] += from[a + 1] * m; to[o + 2] += from[a + 2] * m; to[o + 3] += from[a + 3] * m
                }
            }
            from = to
        }
        for (p in px.indices) {
            val a = from[p * 4]
            fun ch(i: Int) = if (a <= 0.01f) 0 else (from[p * 4 + i] * 255 / a).roundToInt().coerceIn(0, 255)
            px[p] = Color.argb(a.roundToInt().coerceIn(0, 255), ch(1), ch(2), ch(3))
        }
        image.setPixels(px, 0, w, 0, 0, w, h)
    }

    /** Works it out the way `adjustMatrix` in bindings/web/player.js does; offsets out of 255. */
    private fun adjustMatrix(a: JSONObject?): FloatArray? {
        if (a == null) return null
        fun v(key: String, far: Float = 1f) = a.num(key).coerceIn(-far, far)
        val none = FloatArray(20) { if (it % 6 == 0) 1f else 0f }
        var m = none
        fun then(vararg n: Float) { m = FloatArray(20) { at -> val r = at / 5; val c = at % 5; (if (c == 4) n[r * 5 + 4] else 0f) + (0..3).map { n[r * 5 + it] * m[it * 5 + c] }.sum() } }
        fun gain(r: Float, g: Float, b: Float, o: Float = 0f) = then(r, 0f, 0f, 0f, o, 0f, g, 0f, 0f, o, 0f, 0f, b, 0f, o, 0f, 0f, 0f, 1f, 0f)
        fun spin(c: Float, s: Float, k: Float) = then(
            0.213f + c * 0.787f * k - s * 0.213f, 0.715f - c * 0.715f * k - s * 0.715f, 0.072f - c * 0.072f * k + s * 0.928f, 0f, 0f,
            0.213f - c * 0.213f * k + s * 0.143f, 0.715f + c * 0.285f * k + s * 0.14f, 0.072f - c * 0.072f * k - s * 0.283f, 0f, 0f,
            0.213f - c * 0.213f * k - s * 0.787f, 0.715f - c * 0.715f * k + s * 0.715f, 0.072f + c * 0.928f * k + s * 0.072f, 0f, 0f,
            0f, 0f, 0f, 1f, 0f,
        )
        if (v("exposure") != 0f) 2f.pow(v("exposure")).let { gain(it, it, it) }
        if (v("brightness") != 0f) gain(1f, 1f, 1f, v("brightness") * 0.5f)
        if (v("contrast") != 0f) { val k = v("contrast").let { if (it < 0) 1 + it else 1 + it * 2 }; gain(k, k, k, (1 - k) / 2) }
        if (v("warmth") != 0f) gain(1 + v("warmth") * 0.2f, 1f, 1 - v("warmth") * 0.2f)
        if (v("saturation") != 0f) spin(1f, 0f, 1 + v("saturation"))
        if (v("hue", 180f) != 0f) (v("hue", 180f) * PI.toFloat() / 180).let { spin(cos(it), sin(it), 1f) }
        val two = a.optJSONArray("duotone")
        if (two?.length() == 2) {
            val d = hex(two.opt(0))
            val l = hex(two.opt(1), Color.WHITE)
            then(*listOf(Color.red(d) to Color.red(l), Color.green(d) to Color.green(l), Color.blue(d) to Color.blue(l)).flatMap { (x, y) -> val far = (y - x) / 255f; listOf(0.213f * far, 0.715f * far, 0.072f * far, 0f, x / 255f) }.toFloatArray(), 0f, 0f, 0f, 1f, 0f)
        }
        return if (m.indices.all { abs(m[it] - none[it]) < 1e-6 }) null else FloatArray(20) { if (it % 5 == 4) m[it] * 255 else m[it] }
    }

    // ---- one node -----------------------------------------------------------------------

    private fun box(look: JSONObject): RectF {
        val w = max(0f, look.num("width")) / 2
        val h = max(0f, look.num("height")) / 2
        return RectF(-w, -h, w, h)
    }
    /** Each corner's radius, clockwise from the top left, made to fit the way CSS does it. */
    private fun corners(look: JSONObject, r: RectF): List<Float> {
        val own = look.optJSONArray("corners").items().map { max(0f, number(it)) }
        if (own.size != 4) return List(4) { look.num("cornerRadius").coerceIn(0f, min(r.width(), r.height()) / 2) }
        fun fit(long: Float, a: Float, b: Float) = if (a + b > 0) long / (a + b) else 1f
        val k = listOf(1f, fit(r.width(), own[0], own[1]), fit(r.height(), own[1], own[2]), fit(r.width(), own[2], own[3]), fit(r.height(), own[3], own[0])).min()
        return own.map { it * k }
    }
    private fun rounded(r: RectF, c: List<Float>) = Path().apply { addRoundRect(r, c.flatMap { listOf(it, it) }.toFloatArray(), Path.Direction.CW) }
    private fun shape(i: Int): Path {
        val r = box(looks[i])
        return when (types[i]) {
            "ellipse" -> Path().apply { addOval(r, Path.Direction.CW) }
            "path" -> outline(looks[i].text("path"), looks[i].opt("evenOdd") == true)
            else -> rounded(r, corners(looks[i], r))
        }
    }
    private fun outline(d: String?, even: Boolean = false) = outlines.getOrPut("$even${d ?: ""}") { parsePath(d ?: "").apply { fillType = if (even) Path.FillType.EVEN_ODD else Path.FillType.WINDING } }

    private fun node(c: Canvas, i: Int, v: TeqliNode) {
        val look = looks[i]
        val r = box(look)
        /** Half over the edge, or all of it inside or outside. Boxes and ovals move the line itself; a drawn shape is cut. */
        fun pen(width: Float, color: Int, side: String?, plain: Boolean) {
            if (width <= 0 || Color.alpha(color) == 0) return
            var path = shape(i)
            var wide = width
            val s = c.save()
            if (side == "inside" || side == "outside") {
                if (types[i] == "path") {
                    wide *= 2
                    if (side == "inside") c.clipPath(path)
                    else c.clipPath(Path().apply { addRect(RectF(r).apply { inset(-wide - 8, -wide - 8) }, Path.Direction.CW); op(path, Path.Op.DIFFERENCE) })
                } else {
                    val by = if (side == "inside") -min(width, min(r.width(), r.height())) / 2 else width / 2
                    val to = RectF(r).apply { inset(-by, -by) }
                    path = if (types[i] == "ellipse") Path().apply { addOval(to, Path.Direction.CW) } else rounded(to, corners(look, r).map { if (it > 0) max(0f, it + by) else 0f })
                }
            }
            val p = fill(color).apply { style = Paint.Style.STROKE; strokeWidth = wide; strokeMiter = 4f }
            if (plain) { c.drawPath(path, p); return c.restoreToCount(s) }
            p.apply {
                strokeCap = when (look.text("cap")) { "round" -> Paint.Cap.ROUND; "square" -> Paint.Cap.SQUARE; else -> Paint.Cap.BUTT }
                strokeJoin = when (look.text("join")) { "round" -> Paint.Join.ROUND; "bevel" -> Paint.Join.BEVEL; else -> Paint.Join.MITER }
            }
            var dash = look.optJSONArray("dash").items().take(8).map { max(0f, number(it)) }
            if (dash.sum() >= 0.5f) {
                if (dash.size % 2 == 1) dash = dash + dash
                // A dash of no length still draws its round or square ends.
                p.pathEffect = DashPathEffect(dash.map { max(it, 0.01f) }.toFloatArray(), 0f)
            }
            c.drawPath(path, p)
            c.restoreToCount(s)
        }
        /** More fills, then shadows inside, then the outlines. */
        fun layers(path: Path) {
            for (f in look.optJSONArray("fills").objects().take(12)) {
                val see = (f.num("opacity", 1f).coerceIn(0f, 1f) * 255).roundToInt()
                val ramp = gradient(JSONObject().put("width", look.num("width").toDouble()).put("height", look.num("height").toDouble()).put("gradient", f.opt("gradient")))
                if (ramp != null) c.drawPath(path, fill(Color.BLACK).apply { shader = ramp; isDither = true; alpha = see })
                else { val ink = hex(f.opt("color"), 0); c.drawPath(path, fill(ink).apply { alpha = Color.alpha(ink) * see / 255 }) }
            }
            look.optJSONArray("shadows").objects().take(12).forEachIndexed { n, s ->
                if (s.opt("inner") != true) return@forEachIndexed
                val soft = s.num("blur").coerceIn(0f, 200f)
                val grow = max(0f, s.num("spread"))
                val ink = hex(s.opt("color"), 0x66000000)
                val key = listOf<Any>(ink)
                val kept = more["in $i $n"]?.takeIf { it.key == key } ?: filtered(i, v, 2f, soft, null, key, grow + abs(s.num("x")) + abs(s.num("y")) + 8) { b ->
                    b.drawColor(ink)
                    b.translate(s.num("x"), s.num("y"))
                    b.drawPath(path, fill(Color.BLACK).apply { xfermode = PorterDuffXfermode(PorterDuff.Mode.CLEAR) })
                    if (grow > 0) b.drawPath(path, fill(ink).apply { style = Paint.Style.STROKE; strokeWidth = grow * 2; xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC) })
                }.also { more["in $i $n"] = it }
                // As a shader rather than a clip, so the edge stays smooth.
                kept.image?.let { c.drawPath(path, Paint(smooth).apply { shader = BitmapShader(it, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(Matrix().apply { setRectToRect(RectF(0f, 0f, it.width.toFloat(), it.height.toFloat()), kept.box, Matrix.ScaleToFit.FILL) }) } }) }
            }
            pen(look.num("strokeWidth"), v.stroke, look.text("strokeAlign"), false)
            for (s in look.optJSONArray("strokes").objects().take(12)) pen(s.num("width"), hex(s.opt("color"), 0), s.text("align"), true)
        }
        when (types[i]) {
            "rect", "ellipse", "path", "frame" -> {
                val path = shape(i)
                val ramp = gradient(look)
                if (ramp != null) c.drawPath(path, fill(Color.BLACK).apply { shader = ramp; isDither = true })
                else if (Color.alpha(v.fill) > 0) c.drawPath(path, fill(v.fill))
                layers(path)
            }
            "image" -> {
                val path = shape(i)
                val image = look.text("image")?.let { images[it] }
                if (image == null) c.drawPath(path, fill(0xFFDFE4EA.toInt())) else {
                    val to = imageBox(look, r, image.width.toFloat(), image.height.toFloat())
                    // As a shader rather than a clip, so round edges stay smooth.
                    val m = Matrix().apply { setRectToRect(RectF(0f, 0f, image.width.toFloat(), image.height.toFloat()), to, Matrix.ScaleToFit.FILL); postScale(if (look.opt("flipX") == true) -1f else 1f, if (look.opt("flipY") == true) -1f else 1f) }
                    val s = c.save()
                    if (look.text("fit") == "contain") c.clipRect(RectF().also { o -> Matrix(m).mapRect(o, RectF(0f, 0f, image.width.toFloat(), image.height.toFloat())) })
                    c.drawPath(path, Paint(smooth).apply { shader = BitmapShader(image, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(m) } })
                    c.restoreToCount(s)
                }
                layers(path)
            }
            "teqon" -> icon(c, look.obj("icon"), r, v)
        }
        words(c, i, r, v.textColor, v.write)
    }

    private fun gradient(look: JSONObject): Shader? {
        val g = look.optJSONObject("gradient") ?: return null
        val stops = g.optJSONArray("stops").objects().map { it.num("at").coerceIn(0f, 1f) to hex(it.opt("color"), 0) }.sortedBy { it.first }
        if (stops.size < 2) return null
        val at = stops.map { it.first }.toFloatArray()
        val colors = stops.map { it.second }.toIntArray()
        val w = look.num("width")
        val h = look.num("height")
        val a = g.num("angle") * PI.toFloat() / 180
        return when (g.text("type")) {
            "radial" -> RadialGradient(0f, 0f, 1f, colors, at, Shader.TileMode.CLAMP).apply { setLocalMatrix(Matrix().apply { setScale(if (w == 0f) 1f else w / 2, if (h == 0f) 1f else h / 2) }) }
            "angular" -> SweepGradient(0f, 0f, colors, at).apply { setLocalMatrix(Matrix().apply { setRotate(g.num("angle")) }) }
            else -> { val r = (abs(w * cos(a)) + abs(h * sin(a))) / 2; LinearGradient(-cos(a) * r, -sin(a) * r, cos(a) * r, sin(a) * r, colors, at, Shader.TileMode.CLAMP) }
        }
    }

    /** Where the whole picture goes, before its shape cuts it. `focus` says which part a crop keeps. */
    private fun imageBox(look: JSONObject, r: RectF, w: Float, h: Float): RectF {
        if (look.text("fit") == "fill") return r
        val cover = look.text("fit") != "contain"
        val k = if (cover) max(r.width() / w, r.height() / h) * max(1f, look.num("imageZoom", 1f)) else min(r.width() / w, r.height() / h)
        val focus = look.optJSONArray("focus").items().takeIf { cover && it.size == 2 } ?: listOf(0.5, 0.5)
        val x = r.left + (r.width() - w * k) * number(focus[0], 0.5f).coerceIn(0f, 1f)
        val y = r.top + (r.height() - h * k) * number(focus[1], 0.5f).coerceIn(0f, 1f)
        return RectF(x, y, x + w * k, y + h * k)
    }

    private fun icon(c: Canvas, icon: JSONObject, r: RectF, v: TeqliNode) {
        val b = icon.optJSONArray("box").items().map { number(it) }
        if (b.size != 4 || b[2] <= 0 || b[3] <= 0) return
        fun role(x: Any?) = when (x) { "primary" -> v.fill; "secondary" -> v.stroke; else -> hex(x, 0) }
        fun line(color: Int, width: Float) = fill(color).apply { style = Paint.Style.STROKE; strokeWidth = width; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
        val s = c.save()
        c.scale(r.width() / b[2], r.height() / b[3])
        c.translate(-(b[0] + b[2] / 2), -(b[1] + b[3] / 2))
        for (l in icon.optJSONArray("layers").objects()) {
            val path = outline(l.text("path"), l.opt("evenOdd") == true)
            val opacity = l.num("opacity", 1f).coerceIn(0f, 1f)
            val cuts = l.optJSONArray("cut").objects()
            val inside = c.save()
            // Fill and stroke fade together, so where they overlap doesn't show.
            if (opacity < 1 || cuts.isNotEmpty()) c.saveLayer(null, Paint().apply { alpha = (opacity * 255).roundToInt() })
            role(l.opt("fill")).let { if (Color.alpha(it) > 0) c.drawPath(path, fill(it)) }
            role(l.opt("stroke")).let { if (Color.alpha(it) > 0 && l.num("strokeWidth") > 0) c.drawPath(path, line(it, l.num("strokeWidth")).apply { if (l.opt("sharp") == true) { strokeCap = Paint.Cap.SQUARE; strokeJoin = Paint.Join.MITER } }) }
            val erase = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
            for (cut in cuts) {
                if (cut.opt("fill") != false) c.drawPath(outline(cut.text("path")), fill(Color.BLACK).apply { xfermode = erase })
                if (cut.num("width") > 0) c.drawPath(outline(cut.text("path")), line(Color.BLACK, cut.num("width")).apply { xfermode = erase })
            }
            c.restoreToCount(inside)
        }
        c.restoreToCount(s)
    }

    // ---- text ---------------------------------------------------------------------------

    internal fun face(look: JSONObject): Typeface {
        val weight = look.num("fontWeight", 400f).coerceIn(100f, 900f)
        fonts[look.text("font")]?.minByOrNull { abs(it.first - weight) }?.let { return it.second }
        return if (Build.VERSION.SDK_INT >= 28) Typeface.create(Typeface.SANS_SERIF, weight.roundToInt(), false)
        else Typeface.create(Typeface.SANS_SERIF, if (weight >= 600) Typeface.BOLD else Typeface.NORMAL)
    }

    /** A node's words: a number's or a field's instead of the design's, if it has those. */
    private fun words(c: Canvas, i: Int, r: RectF, color: Int, written: Float = 1f) {
        val look = looks[i]
        val w = scene.form.words(i) ?: return text(c, look, r, color, written = written)
        val ink = hex(w.color, color)
        if (!w.typed) return if (w.text == look.text("text")) text(c, look, r, ink) else text(c, look, r, ink, w.text.split("\n"))
        val size = max(1f, look.num("fontSize", 16f))
        val gap = size * look.num("lineHeight", 1.25f)
        val lines = fitting(w.text, look, size, if (w.long) max(1, (r.height() / gap).toInt()) else 1)
        c.save()
        if (w.long) c.translate(0f, (lines.size * gap - r.height()) / 2)
        text(c, look, r, ink, lines)
        c.restore()
    }
    /** What of a typed text fits in its box, as a field would show it. */
    private fun fitting(text: String, look: JSONObject, size: Float, rows: Int): List<String> {
        val ink = TextPaint().apply { textSize = size; typeface = face(look); letterSpacing = look.num("letterSpacing") / size }
        val width = max(1f, look.num("width"))
        if (rows == 1) return listOf(text.take(ink.breakText(text, true, width, null)))
        val set = StaticLayout.Builder.obtain(text, 0, text.length, ink, width.roundToInt()).build()
        return List(min(rows, set.lineCount)) { text.substring(set.getLineStart(it), set.getLineEnd(it)).trimEnd('\n') }
    }

    private fun text(c: Canvas, look: JSONObject, r: RectF, color: Int, instead: List<String>? = null, written: Float = 1f) {
        val lines = instead ?: look.optJSONArray("lines").items().filterIsInstance<String>().ifEmpty { (look.text("text") ?: return).split("\n") }
        if (look.text("text").isNullOrEmpty() && instead == null || Color.alpha(color) == 0) return
        val size = max(1f, look.num("fontSize", 16f))
        val gap = size * look.num("lineHeight", 1.25f)
        val ink = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG).apply { textSize = size; typeface = face(look); this.color = color; letterSpacing = look.num("letterSpacing") / size; isLinearText = true }
        val edge = if (look.text("textStroke") != null) look.num("textStrokeWidth", 1f) else 0f
        val passes = if (edge > 0) listOf(Paint(ink).apply { style = Paint.Style.STROKE; strokeWidth = edge * 2; strokeJoin = Paint.Join.ROUND; this.color = hex(look.opt("textStroke")) }, ink) else listOf(ink)

        val along = look.text("textPath")?.takeIf { it.isNotEmpty() }
        val path = if (along != null) outline(along) else curve(look, size)
        val by = look.text("writeBy")
        if (path != null) {
            val track = PathMeasure(path, false)
            val joined = lines.joinToString(" ")
            val cut = if (written < 1f) Writing.cuts(listOf(joined), written, by)[0] else joined.length
            val width = ink.measureText(joined)
            val start = when (if (along != null) look.text("align") else null) { "left" -> 0f; "right" -> track.length - width; else -> (track.length - width) / 2 }
            val rtl = Character.getDirectionality(joined.firstOrNull { it.isLetter() } ?: 'a').let { it == Character.DIRECTIONALITY_RIGHT_TO_LEFT || it == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC }
            val place = FloatArray(2)
            val turn = FloatArray(2)
            val letters = BreakIterator.getCharacterInstance().apply { setText(joined) }
            for (p in passes) {
                var a = 0
                while (a < joined.length) {
                    val b = letters.following(a)
                    // Each letter is placed by where it falls in the whole line, so kerning and direction are kept.
                    val mid = (ink.getRunAdvance(joined, 0, joined.length, 0, joined.length, rtl, a) + ink.getRunAdvance(joined, 0, joined.length, 0, joined.length, rtl, b)) / 2
                    val d = start + if (rtl) width - mid else mid
                    if (joined[a] != ' ' && a < cut && d >= 0 && d <= track.length && track.getPosTan(d, place, turn)) {
                        val s = c.save()
                        c.translate(place[0], place[1])
                        c.rotate(Math.toDegrees(atan2(turn[1], turn[0]).toDouble()).toFloat())
                        val one = joined.substring(a, b)
                        c.drawText(one, -p.measureText(one) / 2, 0f, p)
                        c.restoreToCount(s)
                    }
                    a = b
                }
            }
            return
        }
        // Words still to be written are left out where they will be, so the lines never move.
        val cuts = if (written < 1f) Writing.cuts(lines, written, by) else null
        // Lines in pieces with looks of their own, if they are still the words the lines hold.
        val styled = look.optJSONArray("pieces").items().map { (it as? JSONArray).objects() }
        if (styled.size == lines.size && lines.indices.all { i -> styled[i].joinToString("") { it.text("text") ?: "" } == lines[i] }) {
            for (p in passes) styled.forEachIndexed { i, all ->
                val y = (i - (lines.size - 1) / 2f) * gap + size * 0.35f
                val rtl = Character.getDirectionality(lines[i].firstOrNull { it.isLetter() } ?: 'a').let { it == Character.DIRECTIONALITY_RIGHT_TO_LEFT || it == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC }
                // A piece with `x` starts there, like the words after a bullet.
                val chunks = mutableListOf<MutableList<JSONObject>>()
                for (one in all) if (chunks.isEmpty() || one.has("x")) chunks += mutableListOf(one) else chunks.last() += one
                var from = 0
                for (chunk in chunks) {
                    val inks = chunk.map { one ->
                        Paint(p).apply {
                            val own = JSONObject().put("font", one.opt("font") ?: look.opt("font")).put("fontWeight", one.opt("fontWeight") ?: look.opt("fontWeight"))
                            textSize = max(1f, one.num("fontSize", size)); typeface = face(own); letterSpacing = look.num("letterSpacing") / textSize
                            if (p === ink && one.text("textColor") != null) this.color = hex(one.opt("textColor"), color)
                            isUnderlineText = one.opt("underline") == true; isStrikeThruText = one.opt("strike") == true
                        }
                    }
                    val words = chunk.map { it.text("text") ?: "" }
                    val wide = words.mapIndexed { n, t -> inks[n].measureText(t) }
                    val width = wide.sum()
                    val left = if (chunk[0].has("x")) r.left + chunk[0].num("x") else when (look.text("align")) { "left" -> r.left; "right" -> r.right - width; else -> -width / 2 }
                    var x = if (rtl) left + width else left
                    for (n in words.indices) {
                        val t = words[n]
                        val cut = (cuts?.get(i) ?: Int.MAX_VALUE) - from
                        from += t.length
                        if (rtl) x -= wide[n]
                        if (cut >= t.length) c.drawText(t, x, y, inks[n])
                        else if (cut > 0) {
                            val done = inks[n].getRunAdvance(t, 0, t.length, 0, t.length, rtl, cut)
                            val s = c.save()
                            if (rtl) c.clipRect(x + wide[n] - done, y - size * 2, x + wide[n] + size, y + size) else c.clipRect(x - size, y - size * 2, x + done, y + size)
                            c.drawText(t, x, y, inks[n])
                            c.restoreToCount(s)
                        }
                        if (!rtl) x += wide[n]
                    }
                }
            }
            return
        }
        for (p in passes) lines.forEachIndexed { i, line ->
            val width = ink.measureText(line)
            val x = when (look.text("align")) { "left" -> r.left; "right" -> r.right - width; else -> -width / 2 }
            val y = (i - (lines.size - 1) / 2f) * gap + size * 0.35f
            val cut = cuts?.get(i) ?: line.length
            if (cut <= 0) return@forEachIndexed
            if (cut >= line.length) { c.drawText(line, x, y, p); return@forEachIndexed }
            val rtl = Character.getDirectionality(line.firstOrNull { it.isLetter() } ?: 'a').let { it == Character.DIRECTIONALITY_RIGHT_TO_LEFT || it == Character.DIRECTIONALITY_RIGHT_TO_LEFT_ARABIC }
            val done = ink.getRunAdvance(line, 0, line.length, 0, line.length, rtl, cut)
            val s = c.save()
            if (rtl) c.clipRect(x + width - done, y - size * 2, x + width + size, y + size) else c.clipRect(x - size, y - size * 2, x + done, y + size)
            c.drawText(line, x, y, p)
            c.restoreToCount(s)
        }
    }

    /** The line bent text sits on. Matches `curvePath` in bindings/web/player.js. */
    private fun curve(look: JSONObject, size: Float): Path? {
        val deg = look.num("curve").coerceIn(-360f, 360f)
        if (deg == 0f) return null
        val pi = PI.toFloat()
        val turn = abs(deg) * pi / 180
        val r = max(1f, look.num("width")) / turn
        val up = if (deg > 0) 1 else -1
        val cy = size * 0.35f - up * r * (1 - cos(min(turn, pi * 2) / 2)) / 2 + up * r
        val half = min(pi, turn / 2 + size * 2 / r)
        return Path().apply { for (i in 0..120) { val t = -half + half * 2 * i / 120; val x = sin(t) * r; val y = cy - up * cos(t) * r; if (i == 0) moveTo(x, y) else lineTo(x, y) } }
    }

    private companion object {
        val OUTLINED = setOf("rect", "ellipse", "path", "frame", "image")
        val BLENDS = setOf("multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity")
    }
}

private val PIECES = Regex("[A-Za-z]|[-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?")

/** Absolute M, L, C and Z. Anything else ends the outline there. */
internal fun parsePath(d: String): Path {
    val path = Path()
    val parts = PIECES.findAll(d).map { it.value }.toList()
    var i = 0
    var command = ""
    fun numbers(n: Int): FloatArray? {
        if (i + n > parts.size) return null
        val out = FloatArray(n) { parts[i + it].toFloatOrNull() ?: return null }
        i += n
        return out
    }
    while (i < parts.size) {
        if (parts[i][0].isLetter()) command = parts[i++]
        when (command) {
            "M" -> { val v = numbers(2) ?: return path; path.moveTo(v[0], v[1]); command = "L" }
            "L" -> { val v = numbers(2) ?: return path; path.lineTo(v[0], v[1]) }
            "C" -> { val v = numbers(6) ?: return path; path.cubicTo(v[0], v[1], v[2], v[3], v[4], v[5]) }
            "Z" -> { path.close(); command = "" }
            else -> return path
        }
    }
    return path
}
