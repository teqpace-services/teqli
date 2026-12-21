package com.teqpace.teqli

import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import java.io.File

/** Fields, dragging and numbers as words, on the two screens of demos/web/sign-up.teq.json. */
class FormTest {
    @get:Rule val rule = createComposeRule()
    private val app = InstrumentationRegistry.getInstrumentation().targetContext
    private fun screen(id: String): String {
        val doc = JSONObject(InstrumentationRegistry.getInstrumentation().context.assets.open("sign-up.teq.json").use { it.readBytes().decodeToString() })
        doc.optJSONArray("screens").objects().filter { it.obj("board").text("id") == id }.forEach { s -> s.keys().forEach { doc.put(it, s.get(it)) } }
        doc.remove("screens")
        return doc.toString()
    }
    private fun field(def: String) = TeqliScene("""{"format":"teq","formatVersion":"0.0.6","board":{"id":"b","width":100,"height":100},"nodes":[{"id":"f","type":"text","look":{"x":50,"y":50,"width":80,"height":20},"field":{$def}}]}""").form.fields[0]

    @Test fun wordsWriteThemselvesIn() {
        val lines = listOf("Hello there", "Ada Obi")
        assertEquals(listOf(0, 0), Writing.cuts(lines, 0f, null))
        // 16 letters, so half is 8: "Hello the".
        assertEquals(listOf(9, 0), Writing.cuts(lines, 0.5f, null))
        assertEquals(listOf(11, 7), Writing.cuts(lines, 1f, null))
        // Four words: a little more than half shows two of them, the whole of the first line.
        assertEquals(listOf(11, 0), Writing.cuts(lines, 0.6f, "words"))
        assertEquals(listOf(11, 3), Writing.cuts(lines, 0.75f, "words"))
    }

    @Test fun numbersAsWords() {
        fun t(c: String, v: Double) = countText(JSONObject("{$c}"), v)
        assertEquals("25%", t("", 0.25))
        assertEquals("₦125,000", t(""""times":250000,"before":"₦","after":""""", 0.5))
        assertEquals("-1,234.50", t(""""times":1,"places":2,"after":""""", -1234.5))
        assertEquals("0.0", t(""""times":1,"places":1,"after":""""", -0.01))
        assertEquals("0%", t("", Double.NaN))
        // Time: the number is seconds.
        assertEquals("1:06", t(""""as":"time","times":220""", 0.3))
        assertEquals("1:02:05", t(""""as":"time","times":1""", 3725.0))
        assertEquals("0:59 left", t(""""as":"time","times":1,"after":" left"""", 59.99))
        assertEquals("-1:05", t(""""as":"time","times":1""", -65.0))
        assertEquals("0:00", t(""""as":"time"""", Double.NaN))
    }
    @Test fun whatIsTypedBecomesAValue() {
        val amount = field(""""kind":"amount","currency":"₦","max":9""")
        assertEquals("25000", amount.plain("₦25,000")); assertEquals("7", amount.plain("007")); assertEquals("0.5", amount.plain(".5"))
        assertEquals("123", amount.plain("١٢٣")); assertEquals("123456789", amount.plain("12345678901")); assertEquals("0", amount.plain("00"))
        assertEquals("₦2,500", amount.retype("2500", 4).text)
        assertEquals(7, amount.retype("₦2,5000", 7).caret)
        assertEquals("-4.2", field(""""kind":"number"""").plain("-4.2"))
        assertEquals("123456", field(""""kind":"code","max":6""").plain("12 34 567"))
        assertEquals("", field(""""kind":"date"""").plain("2026-02-31")); assertEquals("2026-02-28", field(""""kind":"date"""").plain("2026-02-28"))
    }
    @Test fun whatFits() {
        fun fits(def: String, v: String) = field("$def,\"value\":\"$v\"").fits
        assertTrue(fits(""""kind":"email"""", "")); assertFalse(fits(""""kind":"email","required":true""", "  "))
        assertTrue(fits(""""kind":"email"""", "ada@mail.com")); assertFalse(fits(""""kind":"email"""", "ada@mail"))
        assertTrue(fits(""""kind":"phone"""", "+234 801 234 5678")); assertFalse(fits(""""kind":"phone"""", "12"))
        assertFalse(fits(""""kind":"code","max":6""", "123"))
        assertFalse(fits(""""kind":"text","pattern":"a|b"""", "ab")); assertTrue(fits(""""kind":"text","pattern":"("""", "x"))
    }
    @Test fun aLinkThatChecksMarksTheWrongOnes() = TeqliScene(screen("form")).use { s ->
        assertEquals(6, s.values().size)
        assertTrue(s.setValue("email", "ada@mail"))
        assertEquals(1.0, s.input("email.filled")!!, 0.0); assertEquals(0.0, s.input("email.wrong")!!, 0.0)
        assertEquals(emptyList<String>(), s.press(195f, 680f) + s.release(195f, 680f)) // what the check does is ours, not the app's
        assertEquals(1.0, s.input("email.wrong")!!, 0.0)
        assertEquals("name", s.form.goTo?.id)
        s.setValue("email", "ada@mail.com"); s.setValue("name", "Ada"); s.setValue("secret", "long enough")
        assertEquals(0.0, s.input("email.wrong")!!, 0.0)
        assertTrue(s.check()); assertNull(s.value("nobody")); assertFalse(s.setValue("nobody", "x"))
    }
    @Test fun darkColoursReachTheStates() {
        val json = """{"format":"teq","formatVersion":"0.0.6","board":{"id":"b","width":10,"height":10},"tokens":[{"id":"c","name":"c","type":"color","value":"#111111","dark":"#EEEEEE"},{"id":"w","name":"w","type":"words","value":{"fontSize":9},"dark":{"fontSize":20}},{"id":"s","name":"s","type":"shadow","value":{"blur":1},"dark":{"blur":7}}],"nodes":[{"id":"a","type":"rect","look":{"x":5,"y":5,"width":10,"height":10,"fill":"#111111"},"states":{"on":{"fill":"#111111"}},"field":{"kind":"text","hintColor":"#111111"},"tokens":{"hintColor":"c","states.on.fill":"c","words":"w","shadow":"s","states.gone.fill":"c"}}]}"""
        TeqliScene(json, dark = true).use { s ->
            val n = s.nodes[0]
            assertEquals("#111111", n.obj("look").text("fill")); assertFalse(n.obj("look").has("words"))
            assertEquals(7f, n.obj("look").obj("shadow").num("blur"))
            assertEquals("#EEEEEE", n.obj("states").obj("on").text("fill")); assertFalse(n.obj("states").has("gone"))
            assertEquals("#EEEEEE", n.obj("field").text("hintColor"))
        }
    }
    @Test fun tabsShareANumberAndOneIsOff() = TeqliScene("""{"format":"teq","formatVersion":"0.0.6","board":{"id":"b","width":100,"height":100},"inputs":[{"id":"tab","type":"number"},{"id":"shut","type":"boolean","default":true}],"nodes":[{"id":"a","type":"rect","look":{"x":20,"y":50,"width":20,"height":20},"access":{"role":"tab","checked":"tab","is":0}},{"id":"c","type":"rect","look":{"x":60,"y":50,"width":20,"height":20},"access":{"role":"tab","checked":"tab","is":2,"off":"shut"}}]}""").use { s ->
        val f = s.form
        assertEquals(listOf(true, false), f.parts.map { f.isOn(it) }); assertEquals(listOf(false, true), f.parts.map { f.isOff(it) })
        s.setInput("tab", 2); s.setInput("shut", false)
        assertEquals(listOf(false, true), f.parts.map { f.isOn(it) }); assertEquals(listOf(false, false), f.parts.map { f.isOff(it) })
    }

    private lateinit var page: ScrollState
    private fun show(id: String, heard: MutableList<String>): TeqliController = showDoc(screen(id), heard)
    private fun showDoc(doc: String, heard: MutableList<String>): TeqliController {
        val controller = TeqliController()
        rule.mainClock.autoAdvance = false
        rule.setContent {
            page = rememberScrollState()
            root = LocalView.current
            Column(Modifier.testTag("page").verticalScroll(page)) { TeqliDocument(doc, Modifier.testTag("design").width(300.dp), controller, dark = false) { heard += it }; Spacer(Modifier.height(900.dp)) }
        }
        rule.waitUntil(5000) { rule.mainClock.advanceTimeByFrame(); controller.scene != null }
        rule.mainClock.advanceTimeBy(300)
        return controller
    }
    private lateinit var root: View
    private fun controls(v: View): List<FieldControl> = if (v is FieldControl) listOf(v) else if (v is ViewGroup) List(v.childCount) { controls(v.getChildAt(it)) }.flatten() else emptyList()
    private fun <T> ui(act: () -> T): T { val out = rule.runOnUiThread(act); rule.mainClock.advanceTimeBy(200); return out }

    @Test fun typingInTheRealControls() {
        val heard = mutableListOf<String>()
        val c = show("form", heard)
        val all = controls(root).associateBy { it.field.id }
        assertEquals(6, all.size)
        fun type(id: String, text: String) { ui { all[id]!!.requestFocus() }; text.forEach { letter -> ui { all[id]!!.run { text_(letter) } } } }
        type("email", "ada@mail")
        assertEquals("ada@mail", c.value("email")); assertEquals(1.0, c.input("email.focused")!!, 0.0); assertEquals(0.0, c.input("email.wrong")!!, 0.0)
        type("amount", "25000")
        assertEquals("₦25,000", all["amount"]!!.text.toString()); assertEquals("25000", c.values()["amount"])
        assertEquals(1.0, c.input("email.wrong")!!, 0.0); assertEquals(0.0, c.input("email.focused")!!, 0.0)
        assertTrue("email:changed" in heard && "amount:changed" in heard)
        type("name", "Ada")
        heard.clear()
        ui { all["name"]!!.onEditorAction(EditorInfo.IME_ACTION_NEXT) }
        assertEquals(listOf("name:done"), heard); assertTrue(all["email"]!!.hasFocus())
        type("about", "Two\nlines")
        assertEquals("Two\nlines", c.value("about"))
        ui { c.setValue("secret", "short") }
        assertFalse(ui { c.check() })
        assertTrue(all["email"]!!.hasFocus()) // the first that is wrong
        rule.mainClock.advanceTimeBy(500)
        InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot()?.let { b -> File(app.filesDir, "form-android.png").outputStream().use { b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) } }
        rule.onNodeWithContentDescription("Continue").assertHasClickAction()
        // A tap on a field goes to its control.
        rule.onNodeWithTag("design").performTouchInput { click(Offset(width / 2f, height * 190 / 844f)) }
        rule.mainClock.advanceTimeBy(300)
        assertTrue(all["name"]!!.hasFocus())
    }
    private fun FieldControl.text_(c: Char) { text.insert(selectionStart.coerceAtLeast(0), c.toString()) }

    @Test fun draggingSetsAValueAndThePageStillScrolls() {
        val heard = mutableListOf<String>()
        val c = show("home", heard)
        val design = rule.onNodeWithTag("design")
        fun TouchInjectionScope.at(x: Float, y: Float) = Offset(width * x / 390, height * y / 844)
        design.performTouchInput { down(at(115f, 300f)); for (i in 1..10) moveTo(at(115f + 8.5f * i, 300f + i * 3)); up() }
        rule.mainClock.advanceTimeBy(1000)
        assertEquals(0.5, c.input("goal")!!, 0.0)
        assertTrue("$heard", heard.containsAll(listOf("knob:picked", "knob:dropped")))
        assertEquals(0, page.value)
        heard.clear()
        design.performTouchInput { click(at(110f, 420f)) }
        rule.mainClock.advanceTimeBy(300)
        assertTrue("$heard", "card:tapped" in heard)
        design.performTouchInput { down(at(195f, 600f)); for (i in 1..10) moveTo(at(195f, 600f - i * 20)); up() }
        rule.mainClock.advanceTimeBy(600)
        assertTrue("the page didn't scroll", page.value > 0)
    }
    @Test fun aListScrollsInsideTheDesignAndGlassDraws() {
        val rows = (0 until 6).joinToString(",") { """{"id":"row$it","type":"rect","look":{"x":195,"y":${140 + it * 80},"width":360,"height":70,"fill":"#C9BDFF"},"rig":{"parent":"list"}}""" }
        val doc = """{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":390,"height":400},"inputs":[],"nodes":[
            {"id":"list","type":"frame","look":{"x":195,"y":200,"width":380,"height":200},"clip":true,"scroll":"y"},$rows,
            {"id":"glass","type":"rect","look":{"x":195,"y":200,"width":300,"height":100,"fill":"#FFFFFF55","backBlur":12}}]}"""
        val heard = mutableListOf<String>()
        val c = showDoc(doc, heard)
        val design = rule.onNodeWithTag("design")
        fun TouchInjectionScope.at(x: Float, y: Float) = Offset(width * x / 390, height * y / 400)
        design.performTouchInput { down(at(195f, 280f)); for (i in 1..10) moveTo(at(195f, 280f - i * 14)); up() }
        rule.mainClock.advanceTimeBy(1000)
        assertTrue("${c.input("list.scroll")}", c.input("list.scroll")!! > 100)
        assertEquals("the page stays while the list moves", 0, page.value)
        assertTrue("$heard", "list:scrolled" in heard)
        design.performTouchInput { down(at(195f, 380f)); for (i in 1..10) moveTo(at(195f, 380f - i * 30)); up() }
        rule.mainClock.advanceTimeBy(600)
        assertTrue("outside the list, the page scrolls", page.value > 0)
    }
    @Test fun aTallScreenScrollsAndTabsStay() {
        val doc = """{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":390,"height":1400,"scroll":800},"inputs":[],"nodes":[
            {"id":"card","type":"rect","look":{"x":195,"y":500,"width":300,"height":200,"fill":"#C9BDFF"}},
            {"id":"tabs","type":"rect","look":{"x":195,"y":760,"width":390,"height":80,"fill":"#222222"},"fixed":true}]}"""
        val c = showDoc(doc, mutableListOf())
        val design = rule.onNodeWithTag("design")
        val box = design.fetchSemanticsNode().size
        assertEquals(800f / 390f, box.height.toFloat() / box.width, 0.02f)
        fun TouchInjectionScope.at(x: Float, y: Float) = Offset(width * x / 390, height * y / 800)
        design.performTouchInput { down(at(195f, 500f)); for (i in 1..10) moveTo(at(195f, 500f - i * 30)); up() }
        rule.mainClock.advanceTimeBy(2000)
        val top = c.input("screen.scroll")!!
        assertTrue("$top", top > 250)
        assertEquals(500 - top, c.scene!!.node(0).y.toDouble(), 1.0)
        assertEquals(760.0, c.scene!!.node(1).y.toDouble(), 1.0)
    }
    @Test fun aPressBuzzesAndSoundsOnlyWhenTheDesignSaysSo() {
        val doc = """{"format":"teq","formatVersion":"0.0.7","board":{"id":"b","width":390,"height":400},"feel":{"buzz":true,"sound":true},"inputs":[],"nodes":[
            {"id":"go","type":"rect","look":{"x":195,"y":200,"width":300,"height":100,"fill":"#222222"},
             "behavior":{"rules":[{"when":{"press":true},"then":[{"feel":"done"},{"emit":"go"}]}]}}]}"""
        val heard = mutableListOf<String>()
        val c = showDoc(doc, heard)
        val felt = mutableListOf<String>()
        val view = c.scene!!.onFeel!!
        c.scene!!.onFeel = { what, kind -> felt += "$what:$kind"; view(what, kind) }
        rule.onNodeWithTag("design").performTouchInput { click(Offset(width / 2f, height / 2f)) }
        rule.mainClock.advanceTimeBy(300)
        assertEquals("the app hears only its own", listOf("go:go"), heard)
        assertEquals(listOf("teqli-buzz:done", "teqli-sound:done"), felt)
        assertEquals("two notes, about a fifth of a second", 0.2, Feel.samples("done")!!.size / 44100.0, 0.01)
    }
    @Test fun talkBackFindsOnlyTheOpenDialog() {
        val c = show("home", mutableListOf())
        rule.onNodeWithContentDescription("Keep it").assertDoesNotExist()
        rule.onNode(hasProgressBarRangeInfo(androidx.compose.ui.semantics.ProgressBarRangeInfo(0.25f, 0f..1f, 3))).performSemanticsAction(SemanticsActions.SetProgress) { it(0.75f) }
        rule.mainClock.advanceTimeBy(300)
        assertEquals(0.75, c.input("goal")!!, 0.0)
        ui { c.setInput("ask", true) }
        rule.mainClock.advanceTimeBy(600)
        val ids = c.scene!!.form.reachable().map { c.scene!!.nodes[it.i].text("id") }
        assertTrue("$ids", "yes" in ids && "save" !in ids)
    }
}
