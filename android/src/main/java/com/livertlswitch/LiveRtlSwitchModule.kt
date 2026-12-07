package com.livertlswitch

import android.os.Handler
import android.os.Looper
import android.view.Choreographer
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import com.facebook.react.ReactRootView
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.modules.i18nmanager.I18nUtil
import com.facebook.react.views.scroll.ReactHorizontalScrollView
import java.util.WeakHashMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * `I18nManager.forceRTL` only stores the flag. A running surface reads it again only when it is
 * measured, so until the next rotation or keyboard resize it keeps its old root direction and
 * left/right swap - which is why changing to or from an RTL language normally needs a restart.
 *
 * [applyLayoutDirection] stores the flag and re-measures every React root, so each pushes the
 * direction React Native now resolves (I18nUtil) to its surface.
 */
class LiveRtlSwitchModule(reactContext: ReactApplicationContext) :
  NativeLiveRtlSwitchSpec(reactContext) {

  /** Per horizontal scroll view: {layout direction, offset from its start edge}. */
  private val capturedScrollViews = WeakHashMap<ReactHorizontalScrollView, IntArray>()

  override fun applyLayoutDirection(isRTL: Boolean, promise: Promise) {
    val context = reactApplicationContext
    val i18nUtil = I18nUtil.instance

    // allowRTL first: forceRTL has no effect on some configurations while RTL is not allowed.
    i18nUtil.allowRTL(context, true)
    i18nUtil.forceRTL(context, isRTL)

    UiThreadUtil.runOnUiThread {
      val resolvedRTL = i18nUtil.isRTL(context)
      val roots = mutableListOf<ReactRootView>()
      decorView()?.let { collect(it, ReactRootView::class.java, roots) }

      if (roots.isEmpty()) {
        promise.resolve(resolvedRTL)
        return@runOnUiThread
      }

      // Resolve once the layout pass has run - or after a timeout: a root that is detached or
      // hidden never lays out, and the caller must not wait on it forever.
      val settled = AtomicBoolean(false)
      val firstRoot = roots[0]
      lateinit var listener: ViewTreeObserver.OnGlobalLayoutListener
      val settle = Runnable {
        if (!settled.compareAndSet(false, true)) return@Runnable
        val observer = firstRoot.viewTreeObserver
        if (observer.isAlive) observer.removeOnGlobalLayoutListener(listener)
        promise.resolve(resolvedRTL)
      }
      listener = ViewTreeObserver.OnGlobalLayoutListener { settle.run() }

      firstRoot.viewTreeObserver.let { if (it.isAlive) it.addOnGlobalLayoutListener(listener) }

      // ReactSurfaceView.onMeasure re-reads I18nUtil and updates the surface's layout constraints.
      roots.forEach { it.requestLayout() }

      Handler(Looper.getMainLooper()).postDelayed(settle, LAYOUT_TIMEOUT_MS)
    }
  }

  /**
   * A horizontal scroll view keeps its physical scroll offset when its layout direction flips,
   * so after a switch it would show another part of its content: the far end of a strip of tabs,
   * or an empty page of a pager. Records each one's distance from its start edge;
   * [restoreHorizontalScrollPositions] puts it back once the new direction is mounted.
   */
  override fun captureHorizontalScrollPositions(promise: Promise) {
    UiThreadUtil.runOnUiThread {
      capturedScrollViews.clear()

      val views = mutableListOf<ReactHorizontalScrollView>()
      decorView()?.let { collect(it, ReactHorizontalScrollView::class.java, views, descend = true) }

      views.forEach { view ->
        capturedScrollViews[view] = intArrayOf(view.layoutDirection, offsetFromStart(view))
      }

      promise.resolve(views.size)
    }
  }

  override fun restoreHorizontalScrollPositions(promise: Promise) {
    UiThreadUtil.runOnUiThread { restoreOnFrame(promise, 0) }
  }

  private fun restoreOnFrame(promise: Promise, frame: Int) {
    val entries = capturedScrollViews.entries.iterator()

    while (entries.hasNext()) {
      val (view, captured) = entries.next()

      if (view == null || !view.isAttachedToWindow) {
        entries.remove()
        continue
      }

      // Not flipped (yet): its new direction is not mounted, or it sets its own direction.
      if (view.layoutDirection == captured[0]) continue

      val max = maxScrollX(view)
      val offset = minOf(captured[1], max)
      val scrollX = if (view.layoutDirection == View.LAYOUT_DIRECTION_RTL) max - offset else offset

      // ReactHorizontalScrollView.scrollTo also updates Fabric's scroll state for JS.
      view.scrollTo(scrollX, view.scrollY)
      entries.remove()
    }

    if (capturedScrollViews.isEmpty() || frame >= RESTORE_MAX_FRAMES) {
      capturedScrollViews.clear()
      promise.resolve(null)
      return
    }

    Choreographer.getInstance().postFrameCallback { restoreOnFrame(promise, frame + 1) }
  }

  private fun decorView(): View? = reactApplicationContext.currentActivity?.window?.decorView

  companion object {
    const val NAME = NativeLiveRtlSwitchSpec.NAME

    // Upper bound on waiting for the root's layout pass after a direction change.
    private const val LAYOUT_TIMEOUT_MS = 500L

    // How long a restore waits for captured scroll views to take their new direction. React
    // mounts it a frame or two after the restore is asked for; views that never flip (an
    // explicit `direction` style) are dropped once this runs out.
    private const val RESTORE_MAX_FRAMES = 30

    private fun <T : View> collect(view: View, type: Class<T>, out: MutableList<T>, descend: Boolean = false) {
      if (type.isInstance(view)) {
        out.add(type.cast(view)!!)
        // A React root does not host another root; a horizontal list can hold another list.
        if (!descend) return
      }

      if (view is ViewGroup) {
        for (i in 0 until view.childCount) {
          collect(view.getChildAt(i), type, out, descend)
        }
      }
    }

    private fun maxScrollX(view: ReactHorizontalScrollView): Int {
      val content = if (view.childCount > 0) view.getChildAt(0) else return 0
      val viewport = view.width - view.paddingLeft - view.paddingRight
      return maxOf(0, content.width - viewport)
    }

    /** The offset from the view's start edge, which is the right one in RTL. */
    private fun offsetFromStart(view: ReactHorizontalScrollView): Int =
      if (view.layoutDirection == View.LAYOUT_DIRECTION_RTL) maxScrollX(view) - view.scrollX
      else view.scrollX
  }
}
