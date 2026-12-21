// Shows a design in Compose, steps it every frame, and stops when everything has settled. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.provider.Settings
import android.util.Log
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

/** Talks to a [TeqliView] from outside it. */
@Stable
class TeqliController {
    /** The running scene, or null until the file has loaded. */
    var scene: TeqliScene? by mutableStateOf(null)
        internal set
    internal var typing: Typing? = null
    internal val inputs = HashMap<String, Number>()
    internal val awake = Channel<Unit>(Channel.CONFLATED)

    /** Values set before the file loads are kept for it. */
    fun setInput(id: String, value: Number) { inputs[id] = value; scene?.setInput(id, value); wake() }
    fun setInput(id: String, value: Boolean) = setInput(id, if (value) 1 else 0)
    fun play(timeline: String) { scene?.play(timeline); wake() }
    fun stop(timeline: String) { scene?.stop(timeline); wake() }
    /** An input's value now, whether the app or the design set it. Booleans are 0 or 1. */
    fun input(id: String): Double? = scene?.input(id)
    /** What a field holds, by its node's id. Always text: an amount is plain digits, a date is "2026-12-31". */
    fun value(id: String): String? = scene?.value(id)
    /** Put text into a field. False if there is no such field. Sends no event. */
    fun setValue(id: String, text: String): Boolean = (scene?.setValue(id, text) ?: false).also { wake() }
    /** What every field holds, by node id. */
    fun values(): Map<String, String> = scene?.values() ?: emptyMap()
    /** Check every field that shows: marks the wrong ones, goes to the first, and returns whether all are fine. */
    fun check(): Boolean { val ok = scene?.check() ?: true; typing?.settleFocus(); wake(); return ok }
    /** Call after changing the [scene] directly. */
    fun wake() { awake.trySend(Unit) }
}

@Composable
fun rememberTeqliController(): TeqliController = remember { TeqliController() }

/** Plays a `.teq.json` file from `src/main/assets`. [dark] follows the phone when left out. */
@Composable
fun TeqliView(
    asset: String,
    modifier: Modifier = Modifier,
    controller: TeqliController = rememberTeqliController(),
    dark: Boolean = isSystemInDarkTheme(),
    onEvent: (String) -> Unit = {},
) {
    val context = LocalContext.current
    Player(asset, { context.assets.open(asset).use { it.readBytes().decodeToString() } }, modifier, controller, dark, onEvent)
}

/** Plays a document you already have as text. */
@Composable
fun TeqliDocument(
    json: String,
    modifier: Modifier = Modifier,
    controller: TeqliController = rememberTeqliController(),
    dark: Boolean = isSystemInDarkTheme(),
    onEvent: (String) -> Unit = {},
) = Player(json, { json }, modifier, controller, dark, onEvent)

@Composable
private fun Player(key: String, read: () -> String, modifier: Modifier, controller: TeqliController, dark: Boolean, onEvent: (String) -> Unit) {
    val context = LocalContext.current
    val heard by rememberUpdatedState(onEvent)
    var frame by remember { mutableIntStateOf(0) }
    var parts by remember { mutableStateOf(emptyList<Heard>()) }
    val view = LocalView.current
    // What was typed outlives new colours and a turned phone. Passwords aren't written down.
    val typed = rememberSaveable(key) { HashMap<String, String>() }
    val secrets = remember(key) { HashMap<String, String>() }

    LaunchedEffect(key, dark, controller) {
        val scene = try {
            withContext(Dispatchers.Default) { TeqliScene(read(), dark, context.cacheDir) }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { Log.e("teqli", "could not open a design: ${e.message}"); return@LaunchedEffect }
        try {
            scene.setInput("reduceMotion", Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f)
            controller.inputs.forEach { (id, v) -> scene.setInput(id, v) }
            (typed + secrets).forEach { (id, v) -> scene.setValue(id, v) }
            scene.onFeel = { what, kind -> if (what == Feel.BUZZ) Feel.buzz(view, kind) else Feel.sound(view, kind) }
            controller.scene = scene
            while (true) {
                var last = 0L
                do {
                    val moving = withFrameNanos { now ->
                        val dt = if (last == 0L) 1f / 60 else (now - last) / 1e9f
                        last = now
                        scene.step(dt.coerceIn(0f, 0.1f)).also { frame++ }
                    }
                    scene.events().forEach { heard(it) }
                    scene.form.fields.forEach { (if (it.kind == "password") secrets else typed)[it.id] = it.value }
                    controller.typing?.settleFocus()
                    controller.typing?.follow(scene)
                    parts = scene.form.heard() // the same list draws nothing again
                    @Suppress("DEPRECATION") scene.form.news().forEach { view.announceForAccessibility(it) }
                } while (moving)
                controller.awake.receive()
            }
        } finally {
            if (controller.scene === scene) controller.scene = null
            scene.close()
        }
    }

    val scene = controller.scene
    if (scene == null || scene.width <= 0 || scene.height <= 0) return Box(modifier)
    val typing = remember(scene) { Typing(scene.form) { scene.events().forEach { heard(it) }; controller.wake() } }
    DisposableEffect(typing) { controller.typing = typing; onDispose { if (controller.typing === typing) controller.typing = null } }
    BoxWithConstraints(
        modifier.aspectRatio(scene.width / scene.shown).clipToBounds().pointerInput(scene) {
            awaitPointerEventScope {
                // Whether this finger is ours: not on a field, and not scrolling the page.
                var ours = false
                // Pressed on something to drag or scroll: the finger is the design's from the start.
                var holds = false
                fun say(events: List<String>) = events.forEach { heard(it) }
                while (true) {
                    val e = awaitPointerEvent()
                    val p = e.changes.first()
                    val x = p.position.x / size.width * scene.width
                    val y = p.position.y / size.height * scene.shown
                    val mouse = p.type == PointerType.Mouse
                    when (e.type) {
                        PointerEventType.Press -> {
                            if (p.isConsumed || e.changes.size > 1) continue
                            ours = true
                            holds = scene.draggableAt(x, y) >= 0
                            typing.drop()
                            say(scene.press(x, y))
                            typing.settleFocus()
                        }
                        PointerEventType.Move, PointerEventType.Enter -> if (ours || mouse) scene.setPointer(x, y) else continue
                        PointerEventType.Release -> {
                            if (!ours || e.changes.any { it.pressed }) continue
                            ours = false
                            say(scene.release(x, y))
                            scene.setPointer(x, y, mouse)
                            typing.settleFocus()
                        }
                        PointerEventType.Exit -> scene.setPointer(x, y, false)
                        else -> continue
                    }
                    controller.wake()
                    if (mouse) continue
                    // A list around it stays still while a finger plays with the design. With things to
                    // drag, that's only so from one of those: the page scrolls from everywhere else.
                    if (!scene.form.drags || holds || scene.dragged >= 0) p.consume()
                    else if (ours && awaitPointerEvent(PointerEventPass.Final).changes.any { it.id == p.id && it.isConsumed }) { ours = false; scene.setPointer(x, y, false) }
                }
            }
        },
    ) {
        val k = constraints.maxWidth / scene.width
        Canvas(Modifier.matchParentSize()) {
            frame // drawn again every step
            drawIntoCanvas {
                it.nativeCanvas.save()
                it.nativeCanvas.scale(size.width / scene.width, size.height / scene.shown)
                scene.draw(it.nativeCanvas, ((k * 4).roundToInt() / 4f).coerceAtLeast(0.5f))
                it.nativeCanvas.restore()
            }
        }
        Parts(scene, parts, k, { frame }, press = { i ->
            val v = scene.node(i)
            (scene.press(v.x, v.y) + scene.release(v.x, v.y)).forEach { heard(it) }
            scene.setPointer(v.x, v.y, false)
            typing.settleFocus()
            controller.wake()
        }, slide = { p, to -> scene.form.slide(p, to); scene.events().forEach { heard(it) }; controller.wake() })
        Controls(scene, typing, k) { frame }
    }
}
