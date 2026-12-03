package com.tapledger.widget

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF

object WidgetProgressRenderer {

    private const val COLOR_TRACK = 0xFF2E3038.toInt()

    /**
     * Renders a crisp, antialiased rounded-cap horizontal progress bar as a Bitmap,
     * optionally drawing a vertical pace marker (0f..1f) for month-to-date tracking.
     */
    fun renderHorizontalBar(
        progressFraction: Float,
        fillColor: Int,
        paceFraction: Float? = null,
        widthPx: Int = 600,
        heightPx: Int = 28
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(widthPx, heightPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val barHeight = heightPx * 0.5f
        val top = (heightPx - barHeight) / 2f
        val bottom = top + barHeight
        val radius = barHeight / 2f

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_TRACK
            style = Paint.Style.FILL
        }
        canvas.drawRoundRect(RectF(0f, top, widthPx.toFloat(), bottom), radius, radius, trackPaint)

        val clampedProgress = progressFraction.coerceIn(0f, 1f)
        if (clampedProgress > 0f) {
            val fillWidth = (widthPx * clampedProgress).coerceAtLeast(barHeight)
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fillColor
                style = Paint.Style.FILL
            }
            canvas.drawRoundRect(RectF(0f, top, fillWidth, bottom), radius, radius, fillPaint)
        }

        if (paceFraction != null) {
            val paceX = (widthPx * paceFraction.coerceIn(0.02f, 0.98f))
            val markerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                strokeWidth = 4f
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawLine(paceX, 2f, paceX, heightPx - 2f, markerPaint)
        }

        return bitmap
    }
}
