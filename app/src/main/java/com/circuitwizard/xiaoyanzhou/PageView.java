package com.circuitwizard.xiaoyanzhou;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.view.GestureDetector;
import android.view.MotionEvent;
import android.view.ScaleGestureDetector;
import android.view.View;

final class PageView extends View {
    interface Navigation {
        void turn(int direction);
        void followLink(float x, float y);
    }

    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
    private final RectF paper = new RectF();
    private final ScaleGestureDetector pinch;
    private final GestureDetector gestures;
    private Bitmap bitmap;
    private float fit, zoom = 1, left, top;
    private boolean pinched;

    PageView(Context context, Navigation navigation) {
        super(context);
        setBackgroundColor(0xffe9e9e0);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_YES);
        pinch = new ScaleGestureDetector(context, new ScaleGestureDetector.SimpleOnScaleGestureListener() {
            @Override public boolean onScaleBegin(ScaleGestureDetector detector) {
                pinched = true;
                return true;
            }

            @Override public boolean onScale(ScaleGestureDetector detector) {
                zoomAt(zoom * detector.getScaleFactor(), detector.getFocusX(), detector.getFocusY());
                return true;
            }
        });
        pinch.setQuickScaleEnabled(false);
        gestures = new GestureDetector(context, new GestureDetector.SimpleOnGestureListener() {
            @Override public boolean onDown(MotionEvent event) { return true; }

            @Override public boolean onDoubleTap(MotionEvent event) {
                if (zoom > 1.02f) resetZoom();
                else zoomAt(2.4f, event.getX(), event.getY());
                return true;
            }

            @Override public boolean onSingleTapConfirmed(MotionEvent event) {
                if (bitmap != null && !pinched && paper.contains(event.getX(), event.getY())) {
                    navigation.followLink((event.getX() - paper.left) / paper.width(),
                            (event.getY() - paper.top) / paper.height());
                    performClick();
                }
                return true;
            }

            @Override public boolean onScroll(MotionEvent from, MotionEvent to, float dx, float dy) {
                if (!pinch.isInProgress() && zoom > 1.02f) {
                    left -= dx;
                    top -= dy;
                    updatePaper();
                }
                return true;
            }

            @Override public boolean onFling(MotionEvent from, MotionEvent to, float velocityX, float velocityY) {
                if (from == null || pinched || zoom > 1.02f) return false;
                float dx = to.getX() - from.getX();
                float dy = to.getY() - from.getY();
                if (Math.abs(dx) > dp(45) && Math.abs(dx) > 1.5f * Math.abs(dy)) {
                    navigation.turn(dx < 0 ? 1 : -1);
                    return true;
                }
                return false;
            }
        });
    }

    void setBitmap(Bitmap image) {
        bitmap = image;
        resetZoom();
    }

    void resetZoom() {
        zoom = 1;
        if (bitmap != null && getWidth() > 0 && getHeight() > 0) {
            fit = Math.min((getWidth() - dp(14)) / bitmap.getWidth(),
                    (getHeight() - dp(14)) / bitmap.getHeight());
            fit = Math.max(fit, .001f);
            updatePaper();
        }
        invalidate();
    }

    void toggleZoom() {
        if (zoom > 1.02f) resetZoom();
        else zoomAt(2.2f, getWidth() / 2f, getHeight() / 2f);
    }

    private void zoomAt(float scale, float x, float y) {
        if (bitmap == null || fit <= 0) return;
        float next = Math.max(1f, Math.min(5f, scale));
        float ratio = next / zoom;
        left = x - (x - left) * ratio;
        top = y - (y - top) * ratio;
        zoom = next;
        updatePaper();
    }

    private void updatePaper() {
        float width = bitmap.getWidth() * fit * zoom;
        float height = bitmap.getHeight() * fit * zoom;
        left = width <= getWidth() ? (getWidth() - width) / 2f
                : Math.max(getWidth() - width, Math.min(0, left));
        top = height <= getHeight() ? (getHeight() - height) / 2f
                : Math.max(getHeight() - height, Math.min(0, top));
        paper.set(left, top, left + width, top + height);
        invalidate();
    }

    @Override protected void onSizeChanged(int w, int h, int oldWidth, int oldHeight) {
        resetZoom();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (bitmap != null) canvas.drawBitmap(bitmap, null, paper, paint);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        if (event.getActionMasked() == MotionEvent.ACTION_DOWN) pinched = false;
        pinch.onTouchEvent(event);
        gestures.onTouchEvent(event);
        return true;
    }

    @Override public boolean performClick() {
        return super.performClick();
    }

    private float dp(float value) {
        return getResources().getDisplayMetrics().density * value;
    }
}
