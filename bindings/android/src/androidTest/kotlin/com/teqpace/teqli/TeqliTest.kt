package com.teqpace.teqli

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.foundation.layout.width
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

class TeqliTest {
    @get:Rule val rule = createComposeRule()
    private val tests = InstrumentationRegistry.getInstrumentation().context
    private val app = InstrumentationRegistry.getInstrumentation().targetContext
    private fun read(name: String) = tests.assets.open("$name.teq.json").use { it.readBytes().decodeToString() }
    private fun load(name: String) = TeqliScene(read(name), cache = app.cacheDir)
    private fun picture(s: TeqliScene, k: Float = 2f) = Bitmap.createBitmap((s.width * k).toInt(), (s.height * k).toInt(), Bitmap.Config.ARGB_8888).also { b -> Canvas(b).let { it.scale(k, k); s.draw(it, k) } }

    /** Every way to fill, outline, shade and dress words: spec/samples/looks.teq.json, looked at in a few places. */
    @Test fun everyLookIsDrawn() = load("looks").use { s ->
        val b = picture(s)
        File(app.filesDir, "looks-android.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        fun near(x: Int, y: Int, want: List<Int>, what: String) {
            val p = b.getPixel(x * 2, y * 2)
            val got = listOf(p shr 16 and 255, p shr 8 and 255, p and 255)
            assertTrue("$what: $got, not $want", got.zip(want).all { (g, w) -> kotlin.math.abs(g - w) < 14 })
        }
        val orange = listOf(255, 138, 101)
        val dark = listOf(35, 23, 51)
        val white = listOf(255, 255, 255)
        near(24, 24, white, "a round corner"); near(117, 23, orange, "a sharp corner"); near(385, 55, dark, "an outline inside"); near(376, 55, white, "nothing outside it"); near(505, 55, dark, "an outline outside"); near(515, 55, orange, "nothing inside it")
        near(380, 155, listOf(255, 213, 79), "a second outline"); near(143, 265, listOf(60, 36, 57), "a shadow inside"); near(190, 265, orange, "none in the middle"); near(385, 265, listOf(123, 63, 196), "a shadow made bigger")
    }

    @Test fun everyExampleIsDrawn() {
        val files = tests.assets.list("")!!.filter { it.endsWith(".teq.json") }
        assertTrue(files.size > 10)
        for (file in files) load(file.removeSuffix(".teq.json")).use { s ->
            if (file.startsWith("saved-message")) { s.setInput("show", true); s.advance(120) } // empty until it has something to say
            val b = picture(s)
            val px = IntArray(b.width * b.height).also { b.getPixels(it, 0, b.width, 0, 0, b.width, b.height) }
            assertTrue("$file is blank", px.any { it != px[0] })
            File(app.filesDir, file.removeSuffix(".teq.json") + ".png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) }
        }
    }
    @Test fun aPressIsHeardAndChangesTheState() = load("like-button").use { s ->
        assertEquals(listOf("heart:liked"), s.press(200f, 150f))
        s.advance(240)
        assertEquals("on", s.state(s.nodeIndex("heart")))
        assertEquals(0xFFBC2029.toInt() shr 16, s.node(s.nodeIndex("heart")).fill shr 16)
    }
    @Test fun aBadFileSaysWhy() {
        assertTrue(assertThrows(TeqliException::class.java) { TeqliScene("{\"format\":\"nope\"}") }.message!!.isNotEmpty())
        assertThrows(TeqliException::class.java) { TeqliScene("not json") }
    }
    @Test fun oddValuesAreSafe() {
        picture(TeqliScene("""{"format":"teq","formatVersion":"0.0.4","board":{"id":"b","width":100,"height":100},"nodes":[{"id":"a","type":"path","look":{"x":1,"y":1,"width":10,"height":10,"path":"L 3 3 C 1","fill":"red","dash":[0],"gradient":{"stops":7},"shadow":{},"blur":-4,"textPath":"M0 0","text":"x"}}]}"""))
    }
    @Test fun aClosedSceneIsSafe() { val s = load("cat"); s.close(); s.close(); assertFalse(s.step(0.1f)); picture(s) }

    @Test fun theViewHearsATap() {
        val heard = mutableListOf<String>()
        val controller = TeqliController()
        rule.mainClock.autoAdvance = false
        rule.setContent { TeqliDocument(read("like-button"), Modifier.testTag("design").width(200.dp), controller) { heard += it } }
        rule.waitUntil(5000) { rule.mainClock.advanceTimeByFrame(); controller.scene != null }
        rule.mainClock.advanceTimeByFrame()
        rule.onNodeWithTag("design").performTouchInput { down(Offset(width / 2f, height / 2f)); up() }
        rule.mainClock.advanceTimeBy(500)
        assertEquals(listOf("heart:liked"), heard)
    }
}
