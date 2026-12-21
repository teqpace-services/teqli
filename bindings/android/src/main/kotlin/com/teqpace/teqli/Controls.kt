// Real text fields over the fields of a design, and what TalkBack finds in it. MIT OR Apache-2.0.
package com.teqpace.teqli

import android.annotation.SuppressLint
import android.app.DatePickerDialog
import android.content.Context
import android.graphics.Rect
import android.os.Build
import android.text.Editable
import android.text.InputFilter
import android.text.InputType
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.GraphicsLayerScope
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.viewinterop.AndroidView
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

/** What was typed, as the controls tell it. */
internal class Typing(private val form: Form, private val heard: () -> Unit) {
    val controls = HashMap<Field, FieldControl>()
    /** How many pixels a board unit covers. */
    var k = 0f
    fun follow(scene: TeqliScene) { if (k > 0) controls.values.forEach { it.follow(scene, k) } }

    fun edited(c: FieldControl) {
        val f = c.field
        val raw = c.text.toString()
        val now = f.retype(raw, c.selectionStart.coerceAtLeast(0))
        // Letters still being put together are left alone, and a date only counts once it's whole.
        val keep = !f.isNumber && BaseInputConnection.getComposingSpanStart(c.text) >= 0 || f.kind == "date" && now.value.isEmpty()
        form.type(f, now.value)
        if (!keep && now.text != raw) c.put(now.text, now.caret)
        heard()
    }
    fun focused(c: FieldControl, on: Boolean) {
        form.focus(c.field, on)
        if (!on && c.field.value.isEmpty()) c.put("", 0)
        heard()
    }
    /** Return: on to the next field, or done. */
    fun done(c: FieldControl) {
        form.said += "${c.field.id}:done"
        heard()
        if (!c.hasFocus()) return // the app has taken it somewhere
        val next = form.fields.dropWhile { it !== c.field }.drop(1).firstNotNullOfOrNull { f -> controls[f]?.takeIf { it.isShown && it.isEnabled } }
        if (next != null) next.grab() else if (c.field.kind != "search") drop()
    }
    fun drop() { controls.values.firstOrNull { it.hasFocus() }?.let { it.clearFocus(); it.keyboard { hideSoftInputFromWindow(it.windowToken, 0) } } }
    /** After a check, the first field that is wrong gets the focus. */
    fun settleFocus() { form.goTo?.let { f -> form.goTo = null; controls[f]?.grab() } }
}

@SuppressLint("ViewConstructor", "AppCompatCustomView")
internal class FieldControl(context: Context, val field: Field, private val look: org.json.JSONObject, last: Boolean, private val typing: Typing) : EditText(context), TextWatcher {
    private var changing = false
    private var styled: Any? = null
    private val long = field.kind == "long"

    init {
        background = null
        setPadding(0, 0, 0, 0)
        includeFontPadding = false
        gravity = (if (long) Gravity.TOP else Gravity.CENTER_VERTICAL) or when (look.text("align")) { "left" -> Gravity.LEFT; "right" -> Gravity.RIGHT; else -> Gravity.CENTER_HORIZONTAL }
        inputType = InputType.TYPE_CLASS_TEXT or when (field.kind) {
            "email" -> InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            "password" -> InputType.TYPE_TEXT_VARIATION_PASSWORD
            "long" -> InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            else -> 0
        }
        when (field.kind) {
            "phone" -> inputType = InputType.TYPE_CLASS_PHONE
            "code" -> inputType = InputType.TYPE_CLASS_NUMBER
            "date" -> inputType = InputType.TYPE_CLASS_DATETIME or InputType.TYPE_DATETIME_VARIATION_DATE
            // The number keyboards refuse the currency and the commas we put in, so those two let anything through.
            "number", "amount" -> { setRawInputType(InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL or if (field.kind == "number") InputType.TYPE_NUMBER_FLAG_SIGNED else 0) }
        }
        if (field.kind == "code" || field.kind == "date") { val raw = inputType; keyListener = android.text.method.TextKeyListener.getInstance(); setRawInputType(raw) }
        isSingleLine = !long
        if (field.kind == "password") transformationMethod = android.text.method.PasswordTransformationMethod.getInstance()
        imeOptions = (if (long) EditorInfo.IME_ACTION_NONE else if (field.kind == "search") EditorInfo.IME_ACTION_SEARCH else if (last) EditorInfo.IME_ACTION_DONE else EditorInfo.IME_ACTION_NEXT) or EditorInfo.IME_FLAG_NO_EXTRACT_UI or EditorInfo.IME_FLAG_NO_FULLSCREEN
        val max = field.def.num("max").toInt()
        if (max > 0 && !field.isNumber && field.kind != "code" && field.kind != "date") filters = arrayOf(InputFilter.LengthFilter(max))
        if (Build.VERSION.SDK_INT >= 26) {
            if (field.def.opt("autofill") == false) importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
            else mapOf("email" to View.AUTOFILL_HINT_EMAIL_ADDRESS, "password" to View.AUTOFILL_HINT_PASSWORD, "phone" to View.AUTOFILL_HINT_PHONE, "code" to "smsOTPCode")[field.kind]?.let { setAutofillHints(it) }
        }
        if (field.kind == "date") { showSoftInputOnFocus = false; setOnClickListener { pickDate() } }
        setText(field.shown())
        addTextChangedListener(this)
        setOnFocusChangeListener { _, on -> typing.focused(this, on); if (on && field.kind == "date") pickDate() }
        setOnEditorActionListener { _, _, e -> if (long) false else { if (e == null || e.action == KeyEvent.ACTION_DOWN) typing.done(this); true } }
    }
    override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
    override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
    override fun afterTextChanged(s: Editable?) { if (!changing) typing.edited(this) }

    /** Change the text without hearing about it. */
    fun put(to: String, caret: Int = to.length) {
        if (text.toString() == to) return
        changing = true
        setText(to)
        setSelection(caret.coerceIn(0, length()))
        changing = false
    }
    fun keyboard(use: InputMethodManager.() -> Unit) { (context.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).use() }
    fun grab() { if (requestFocus() && field.kind != "date") keyboard { showSoftInput(this@FieldControl, 0) } }
    private fun pickDate() {
        val (y, m, d) = field.value.split("-").mapNotNull { it.toIntOrNull() }.takeIf { it.size == 3 } ?: java.util.Calendar.getInstance().let { listOf(it.get(1), it.get(2) + 1, it.get(5)) }
        DatePickerDialog(context, { _, yy, mm, dd -> setText(String.format(Locale.ROOT, "%04d-%02d-%02d", yy, mm + 1, dd)) }, y, m - 1, d).show()
    }

    /** Dress it as the node is now. */
    fun follow(scene: TeqliScene, k: Float) {
        val place = scene.form.place(field)
        val v = scene.node(field.i)
        field.controlled = place != null
        if (place == null && hasFocus()) typing.drop()
        visibility = if (place != null) VISIBLE else INVISIBLE
        if (BaseInputConnection.getComposingSpanStart(text) < 0 && !(field.kind == "date" && field.value.isEmpty() && hasFocus())) put(field.shown())
        if (place == null) return
        val off = scene.form.isOff(field)
        if (isEnabled == off) { if (off && hasFocus()) typing.drop(); isEnabled = !off }
        if (field.kind == "password") {
            val shown = scene.form.isShown(field)
            if (shown != (transformationMethod == null)) {
                val at = selectionEnd
                transformationMethod = if (shown) null else android.text.method.PasswordTransformationMethod.getInstance()
                setSelection(at.coerceIn(0, text.length))
            }
        }
        val w = look.num("width")
        val h = look.num("height")
        clipBounds = if (place.width() > w - 0.01f && place.height() > h - 0.01f) null
        else Rect(((place.left + w / 2) * k).roundToInt(), ((place.top + h / 2) * k).roundToInt(), ((place.right + w / 2) * k).roundToInt(), ((place.bottom + h / 2) * k).roundToInt())
        val style = v.textColor to k
        if (style == styled) return
        styled = style
        val size = max(1f, look.num("fontSize", 16f)) * k
        setTextSize(TypedValue.COMPLEX_UNIT_PX, size)
        typeface = scene.drawing.face(look)
        setTextColor(v.textColor)
        if (Build.VERSION.SDK_INT >= 29) textCursorDrawable = textCursorDrawable?.mutate()?.apply { setTint(v.textColor) }
        letterSpacing = look.num("letterSpacing") * k / size
        if (!long) return
        // Its lines sit where the drawing puts them.
        val gap = size * look.num("lineHeight", 1.25f)
        val font = paint.fontMetrics
        setLineSpacing(gap - (font.descent - font.ascent), 1f)
        setPadding(0, max(0f, gap / 2 + size * 0.35f + font.ascent).roundToInt(), 0, 0)
    }
    override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(info)
        if (Build.VERSION.SDK_INT >= 26) { info.hintText = field.label; if (length() == 0) info.isShowingHintText = true } else info.contentDescription = field.label
        if (length() == 0) info.text = field.label
        info.isContentInvalid = field.wrong
        if (field.wrong) info.error = field.def.text("wrong")
    }
}

/** Follows a node: as big as its box, placed, turned and scaled the way it is drawn. */
private fun Modifier.on(scene: TeqliScene, i: Int, frame: () -> Int, k: Float, fades: Boolean): Modifier {
    val look = scene.nodes[i].obj("look")
    val w = (look.num("width") * k).roundToInt().coerceAtLeast(1)
    val h = (look.num("height") * k).roundToInt().coerceAtLeast(1)
    return layout { m, _ -> val p = m.measure(Constraints.fixed(w, h)); layout(w, h) { p.placeWithLayer(0, 0, layerBlock = { frame(); over(scene.node(i), w, h, k, fades) }) } }
}
private fun GraphicsLayerScope.over(v: TeqliNode, w: Int, h: Int, k: Float, fades: Boolean) {
    transformOrigin = TransformOrigin.Center
    translationX = v.x * k - w / 2f; translationY = v.y * k - h / 2f
    rotationZ = Math.toDegrees(v.rotation.toDouble()).toFloat()
    scaleX = v.scaleX; scaleY = v.scaleY
    if (fades) alpha = v.opacity.coerceIn(0f, 1f)
}

/** A control for each field. They are moved by the layers they are in, and dressed on each [frame]. */
@Composable
internal fun Controls(scene: TeqliScene, typing: Typing, k: Float, frame: () -> Int) {
    SideEffect { typing.k = k; typing.follow(scene) }
    for ((n, f) in scene.form.fields.withIndex()) key(scene, f) {
        AndroidView(
            factory = { FieldControl(it, f, scene.nodes[f.i].obj("look"), n == scene.form.fields.lastIndex, typing).also { c -> typing.controls[f] = c } },
            modifier = Modifier.on(scene, f.i, frame, k, true),
            onRelease = { typing.controls.remove(f); f.controlled = false },
        )
    }
}

/** What TalkBack hears of a part. It only changes when one of these does. */
internal data class Heard(val i: Int, val label: String, val on: Boolean?, val amount: Float?, val value: String?, val off: Boolean)
internal fun Form.heard() = reachable().map { Heard(it.i, label(it), isOn(it), amount(it), valueText(it), isOff(it)) }

/** An empty box over each part, for TalkBack to find. Nothing is drawn, and fingers go through. */
@Composable
internal fun Parts(scene: TeqliScene, heard: List<Heard>, k: Float, frame: () -> Int, press: (Int) -> Unit, slide: (Part, Float) -> Unit) {
    for (h in heard) key(scene, h.i) {
        val p = scene.form.parts.first { it.i == h.i }
        Box(Modifier.on(scene, h.i, frame, k, false).semantics {
            contentDescription = h.label
            when (p.role) {
                "button" -> role = Role.Button
                "checkbox" -> role = Role.Checkbox
                "switch" -> role = Role.Switch
                "tab" -> role = Role.Tab
                "image" -> role = Role.Image
                "heading" -> heading()
                "dialog" -> paneTitle = h.label
            }
            h.on?.let { if (p.role == "checkbox" || p.role == "switch") toggleableState = ToggleableState(it) else selected = it }
            h.amount?.let { progressBarRangeInfo = ProgressBarRangeInfo(it, 0f..1f, max(0, scene.form.stops(p) - 2)) }
            h.value?.let { stateDescription = it }
            if (h.off) disabled()
            if (p.press) onClick { if (!h.off) press(h.i); !h.off }
            if (p.slides != null && !h.off) setProgress { slide(p, it); true }
        })
    }
}
