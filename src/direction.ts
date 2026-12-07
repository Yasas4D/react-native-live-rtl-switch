import { I18nManager } from 'react-native';
import NativeLiveRtlSwitch from './NativeLiveRtlSwitch';

/**
 * Whether the direction can change without a restart: the native module is linked (New
 * Architecture). False in a binary built without it, where you should keep a restart flow.
 */
export function isLiveRTLAvailable(): boolean {
  return NativeLiveRtlSwitch != null;
}

/**
 * The direction last asked of the native root, starting from what the app booted with. Kept
 * apart from what React Native resolves (an RTL device locale with RTL allowed keeps the native
 * flag RTL even when LTR is asked), so asking again for the same direction is a no-op.
 */
let requestedRTL: boolean = I18nManager.getConstants().isRTL;

/** The direction last asked of the native root (see {@link applyLayoutDirection}). */
export function getRequestedRTL(): boolean {
  return requestedRTL;
}

/**
 * `I18nManager.isRTL` and `I18nManager.getConstants()` are a snapshot taken when the JS bundle
 * loads, and many libraries read them while rendering (React Navigation, react-native-tab-view,
 * pager-view, React Native Paper…). `getConstants()` returns the same object to every caller,
 * so writing the new value into it makes their next render agree with the native root.
 *
 * Values a library captured at module scope stay as they were - see the README.
 */
export function syncI18nManager(isRTL: boolean): void {
  try {
    const constants = I18nManager.getConstants() as { isRTL: boolean };

    if (constants.isRTL !== isRTL) {
      constants.isRTL = isRTL;
    }

    if (I18nManager.isRTL !== isRTL) {
      (I18nManager as { isRTL: boolean }).isRTL = isRTL;
    }
  } catch (error) {
    console.warn(
      '[react-native-live-rtl-switch] Could not update I18nManager',
      error
    );
  }
}

/**
 * Stores the RTL flag for the next launch and lays the running app's native root out again in
 * that direction, with the left/right swap on in RTL. Also updates `I18nManager.isRTL`.
 *
 * It does not change the React tree: render a {@link LiveRTLView} (or your own root view with an
 * explicit `direction` style) for that. Prefer {@link prepareDirectionChange} and
 * {@link completeDirectionChange}, which call this in the right order.
 *
 * @returns false when the native module is unavailable or the call failed.
 */
export async function applyLayoutDirection(isRTL: boolean): Promise<boolean> {
  if (!NativeLiveRtlSwitch) {
    return false;
  }

  try {
    requestedRTL = isRTL;
    const resolvedRTL = await NativeLiveRtlSwitch.applyLayoutDirection(isRTL);
    // The value a restart would have given I18nManager.
    syncI18nManager(Boolean(resolvedRTL));
    return true;
  } catch (error) {
    console.warn(
      '[react-native-live-rtl-switch] applyLayoutDirection failed',
      error
    );
    return false;
  }
}

/**
 * Android only: records each horizontal scroll view's distance from its start edge. Called by
 * {@link prepareDirectionChange}; restored by {@link completeDirectionChange}.
 */
export async function captureHorizontalScrollPositions(): Promise<void> {
  try {
    await NativeLiveRtlSwitch?.captureHorizontalScrollPositions();
  } catch (error) {
    console.warn(
      '[react-native-live-rtl-switch] captureHorizontalScrollPositions failed',
      error
    );
  }
}

/** See {@link captureHorizontalScrollPositions}. Waits natively for the new direction to mount. */
export function restoreHorizontalScrollPositions(): void {
  NativeLiveRtlSwitch?.restoreHorizontalScrollPositions().catch(
    (error: unknown) => {
      console.warn(
        '[react-native-live-rtl-switch] restoreHorizontalScrollPositions failed',
        error
      );
    }
  );
}

/**
 * Step 1 of a switch. Call it right BEFORE you render the new language (before setting your
 * language state), and await it.
 *
 * The native left/right swap has no visible effect while the React root is LTR, so it is
 * switched on before an RTL render and off after an LTR one - no frame ever shows RTL layout
 * without the swap. For an RTL target this applies the native direction now; for an LTR target
 * {@link completeDirectionChange} does it after the render.
 *
 * @returns false when the direction has to change but cannot change live (native module
 * missing or failing): keep the current language and fall back to a restart flow.
 */
export async function prepareDirectionChange(
  nextIsRTL: boolean
): Promise<boolean> {
  // Same direction (e.g. English → French): nothing native to do.
  if (nextIsRTL === requestedRTL) {
    return true;
  }

  if (!isLiveRTLAvailable()) {
    return false;
  }

  await captureHorizontalScrollPositions();

  return nextIsRTL ? applyLayoutDirection(true) : true;
}

/**
 * Step 2 of a switch. Call it after the new direction has rendered (in an effect).
 * {@link LiveRTLView} does this for you.
 *
 * Switches the native swap off after an LTR render, restores horizontal scroll positions
 * (Android), and on startup repairs a stored native direction that disagrees with `isRTL`.
 */
export function completeDirectionChange(isRTL: boolean): void {
  if (!isLiveRTLAvailable()) {
    return;
  }

  if (requestedRTL !== isRTL) {
    applyLayoutDirection(isRTL);
  }

  restoreHorizontalScrollPositions();
}
