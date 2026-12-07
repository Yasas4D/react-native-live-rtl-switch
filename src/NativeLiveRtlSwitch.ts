import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  /**
   * Stores the RTL flag (as `I18nManager.forceRTL` does, so it survives a restart) and
   * re-applies the layout direction and the left/right swap to every running React Native
   * surface. Resolves with the direction React Native resolved for the flag.
   */
  applyLayoutDirection(isRTL: boolean): Promise<boolean>;

  /**
   * Android: records how far each horizontal scroll view is from its start edge, before a
   * direction change. iOS: nothing to do, resolves with 0.
   */
  captureHorizontalScrollPositions(): Promise<number>;

  /**
   * Android: puts each captured horizontal scroll view back at the same distance from its start
   * edge once its new direction is mounted. iOS: nothing to do.
   */
  restoreHorizontalScrollPositions(): Promise<void>;
}

// `get`, not `getEnforcing`: without the native module (an older binary running a newer JS
// bundle, or the old architecture) the library reports itself unavailable instead of throwing.
export default TurboModuleRegistry.get<Spec>('LiveRtlSwitch');
