import { useEffect, useMemo } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { completeDirectionChange } from './direction';

export type LiveRTLViewProps = ViewProps & {
  /** The direction of the language on screen. */
  isRTL: boolean;
};

/**
 * The root view of your app: lays its subtree out in `isRTL`'s direction and completes each
 * switch once it has rendered (see `completeDirectionChange`).
 *
 * It always sets `direction` explicitly - that is what makes the native left/right swap
 * invisible while the app is LTR, the property the switch order relies on. Render it above your
 * navigation container and everything else that should follow the language. Fills its parent
 * (`flex: 1`) unless `style` says otherwise.
 */
export function LiveRTLView({ isRTL, style, ...rest }: LiveRTLViewProps) {
  useEffect(() => {
    completeDirectionChange(isRTL);
  }, [isRTL]);

  const directionStyle = useMemo(
    () => (isRTL ? styles.rtl : styles.ltr),
    [isRTL]
  );

  return <View {...rest} style={[styles.fill, style, directionStyle]} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  ltr: { direction: 'ltr' },
  rtl: { direction: 'rtl' },
});
