// Shows a design in Compose, steps it every frame, and stops when everything has settled. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.provider.Settings
import android.util.Log
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.PointerType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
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
    internal val inputs = HashMap<String, Number>()
    internal val awake = Channel<Unit>(Channel.CONFLATED)

    /** Values set before the file loads are kept for it. */
    fun setInput(id: String, value: Number) { inputs[id] = value; scene?.setInput(id, value); wake() }
    fun setInput(id: String, value: Boolean) = setInput(id, if (value) 1 else 0)
    fun play(timeline: String) { scene?.play(timeline); wake() }
    fun stop(timeline: String) { scene?.stop(timeline); wake() }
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

    LaunchedEffect(key, dark, controller) {
        val scene = try {
            withContext(Dispatchers.Default) { TeqliScene(read(), dark, context.cacheDir) }
        } catch (e: CancellationException) { throw e } catch (e: Exception) { Log.e("teqli", "could not open a design: ${e.message}"); return@LaunchedEffect }
        try {
            scene.setInput("reduceMotion", Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f)
            controller.inputs.forEach { (id, v) -> scene.setInput(id, v) }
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
    Canvas(
        modifier.aspectRatio(scene.width / scene.height).clipToBounds().pointerInput(scene) {
            awaitPointerEventScope {
                while (true) {
                    val e = awaitPointerEvent()
                    val p = e.changes.first()
                    val x = p.position.x / size.width * scene.width
                    val y = p.position.y / size.height * scene.height
                    when (e.type) {
                        PointerEventType.Press -> scene.press(x, y).forEach { heard(it) }
                        PointerEventType.Move, PointerEventType.Enter -> scene.setPointer(x, y)
                        PointerEventType.Release -> scene.setPointer(x, y, p.type == PointerType.Mouse)
                        PointerEventType.Exit -> scene.setPointer(x, y, false)
                        else -> continue
                    }
                    // A list around it stays still while a finger plays with the design.
                    if (p.type != PointerType.Mouse) p.consume()
                    controller.wake()
                }
            }
        },
    ) {
        frame // drawn again every step
        val k = size.width / scene.width
        drawIntoCanvas {
            it.nativeCanvas.save()
            it.nativeCanvas.scale(k, size.height / scene.height)
            scene.draw(it.nativeCanvas, ((k * 4).roundToInt() / 4f).coerceAtLeast(0.5f))
            it.nativeCanvas.restore()
        }
    }
}
