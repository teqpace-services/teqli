package com.teqpace.teqli

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Build
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.sin

/**
 * Buzzes and small sounds, for designs that turn them on. The buzz is the phone's own, so it follows the
 * person's touch settings. The sounds are made here, a few quiet notes, and don't play when touch sounds are off.
 */
object Feel {
    const val BUZZ = "teqli-buzz"
    const val SOUND = "teqli-sound"

    /** [pitch, start, length]: in hertz and seconds. The same notes as the web player's. */
    private val NOTES = mapOf(
        "tap" to listOf(floatArrayOf(1100f, 0f, 0.03f)),
        "tick" to listOf(floatArrayOf(1900f, 0f, 0.018f)),
        "done" to listOf(floatArrayOf(660f, 0f, 0.07f), floatArrayOf(990f, 0.07f, 0.11f)),
        "oops" to listOf(floatArrayOf(330f, 0f, 0.09f), floatArrayOf(247f, 0.1f, 0.13f)),
        "firm" to listOf(floatArrayOf(140f, 0f, 0.07f)),
    )
    private const val RATE = 44100

    fun buzz(view: View, kind: String) {
        val r = Build.VERSION.SDK_INT >= 30
        view.performHapticFeedback(when (kind) {
            "tick" -> HapticFeedbackConstants.CLOCK_TICK
            "done" -> if (r) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
            "oops" -> if (r) HapticFeedbackConstants.REJECT else HapticFeedbackConstants.LONG_PRESS
            "firm" -> HapticFeedbackConstants.LONG_PRESS
            else -> HapticFeedbackConstants.VIRTUAL_KEY
        })
    }

    /** The sound as samples: each note rises fast and fades. */
    fun samples(kind: String): ShortArray? {
        val notes = NOTES[kind] ?: return null
        val end = notes.maxOf { it[1] + it[2] } + 0.02f
        val out = ShortArray((end * RATE).toInt())
        for ((pitch, at, long) in notes.map { Triple(it[0], it[1], it[2]) }) {
            val from = (at * RATE).toInt()
            val n = (long * RATE).toInt()
            for (i in 0 until n) {
                val t = i.toFloat() / RATE
                val level = 0.08f * minOf(1f, t / 0.005f) * exp(-6f * t / long)
                val wave = sin(2 * PI * pitch * t).toFloat().let { if (kind == "firm") it * 0.8f + 0.2f * sin(6 * PI * pitch * t).toFloat() else it }
                val k = from + i
                if (k < out.size) out[k] = (out[k] + level * wave * Short.MAX_VALUE).toInt().coerceIn(-32767, 32767).toShort()
            }
        }
        return out
    }

    fun sound(view: View, kind: String) {
        val on = Settings.System.getInt(view.context.contentResolver, Settings.System.SOUND_EFFECTS_ENABLED, 1) != 0
        val pcm = samples(kind) ?: return
        if (!on) return
        try {
            val track = AudioTrack.Builder()
                .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                .setAudioFormat(AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(pcm.size * 2)
                .build()
            track.write(pcm, 0, pcm.size)
            track.setNotificationMarkerPosition(pcm.size - 1)
            track.setPlaybackPositionUpdateListener(object : AudioTrack.OnPlaybackPositionUpdateListener {
                override fun onMarkerReached(t: AudioTrack) { t.release() }
                override fun onPeriodicNotification(t: AudioTrack) {}
            })
            track.play()
        } catch (_: Exception) {
            // No sound is better than a design that stops.
        }
    }
}
