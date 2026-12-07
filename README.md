# react-native-live-rtl-switch

[![npm](https://img.shields.io/npm/v/react-native-live-rtl-switch.svg)](https://www.npmjs.com/package/react-native-live-rtl-switch)
[![license](https://img.shields.io/npm/l/react-native-live-rtl-switch.svg)](LICENSE)

Switch a React Native app between left-to-right and right-to-left languages (English ⇄ Arabic, Hebrew, Persian, Urdu…) **instantly, without restarting the app**.

No `RNRestart.restart()`, no "Restart required" dialog, no lost session: the screen the user is on flips direction in one render, and their navigation stack, scroll positions and typed input stay as they were.

```tsx
<LiveRTLView isRTL={isRTL}>
  <App />
</LiveRTLView>
```

## Why a restart is normally needed

React Native keeps the layout direction in three places:

1. **Strings**: your i18n library re-renders them. Live.
2. **The React tree**: a `direction` style flips flex rows and `start`/`end`. Live, but `marginLeft`, `paddingRight`, `left` and friends stay where they are.
3. **The native root**: when a surface starts, React Native gives it a root layout direction and the **left↔right swap** that mirrors `marginLeft` & co. in RTL. `I18nManager.forceRTL()` only stores a flag for the next start, and `I18nManager.isRTL` is a snapshot taken when the bundle loads.

This library re-applies the direction and the swap to the **running** surface (iOS and Android), flips the two steps in an order that never shows a half-mirrored frame, keeps `I18nManager.isRTL` in step, and fixes Android horizontal scroll views that would otherwise jump after a switch.

## Requirements

- React Native with the **New Architecture** (Fabric). Tested with React Native 0.88 on iOS and Android.
- iOS: an app using scenes/windows the standard way (`RCTReactNativeFactory`, `RCTRootViewFactory`).
- Android: `android:supportsRtl="true"` in your `AndroidManifest.xml` (the React Native template sets it).

On the old architecture, or in a binary built without this native module, `isLiveRTLAvailable()` returns `false` so you can keep a restart flow.

## Installation

```sh
npm install react-native-live-rtl-switch
# or
yarn add react-native-live-rtl-switch

cd ios && pod install
```

Then rebuild the native app (a JS reload is not enough the first time).

## Usage

Two pieces:

- **`LiveRTLView`**: the root view of your app. It always sets `direction` explicitly and completes each switch after it renders.
- **`createLanguageSwitcher`**: returns a `switchLanguage(language)` function that prepares the native side, then calls your code to put the language on screen.

### With i18next (react-i18next)

```tsx
import React, { createContext, useContext, useMemo, useRef, useState } from 'react';
import i18n from 'i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LiveRTLView, createLanguageSwitcher } from 'react-native-live-rtl-switch';

const isRTLLanguage = (lng: string) => i18n.dir(lng) === 'rtl';

const LanguageContext = createContext({
  language: 'en',
  switchLanguage: (_lng: string) => Promise.resolve(),
});

export function LanguageProvider({
  initialLanguage,
  children,
}: {
  initialLanguage: string;
  children: React.ReactNode;
}) {
  const [language, setLanguage] = useState(initialLanguage);
  const languageRef = useRef(language);

  const switchLanguage = useMemo(
    () =>
      createLanguageSwitcher({
        isRTL: isRTLLanguage,
        getLanguage: () => languageRef.current,
        applyLanguage: async (next) => {
          await AsyncStorage.setItem('language', next); // for the next cold start
          languageRef.current = next;
          i18n.changeLanguage(next); // notifies useTranslation() synchronously…
          setLanguage(next); // …and React batches it all into one render
        },
        onLiveSwitchUnavailable: (next) => {
          // Old binary without the native module: your previous restart flow.
        },
      }),
    []
  );

  const value = useMemo(() => ({ language, switchLanguage }), [language, switchLanguage]);

  return (
    <LanguageContext.Provider value={value}>
      <LiveRTLView isRTL={isRTLLanguage(language)}>{children}</LiveRTLView>
    </LanguageContext.Provider>
  );
}

export const useLanguage = () => useContext(LanguageContext);
```

```tsx
// anywhere
const { switchLanguage } = useLanguage();
<Button title="العربية" onPress={() => switchLanguage('ar')} />;
```

Put `LanguageProvider` above your navigation container and everything else that should follow the language.

> With bundled translations (no async backend), `i18n.changeLanguage()` notifies `useTranslation()` synchronously, so everything re-renders once. If you lazy-load translations, load them before calling `setLanguage`.

### Without a helper: the two steps

If you manage the switch yourself, keep this order:

```ts
import { prepareDirectionChange, completeDirectionChange } from 'react-native-live-rtl-switch';

// 1. BEFORE rendering the new language
const ok = await prepareDirectionChange(nextIsRTL);
if (!ok) return showRestartPrompt(); // direction can't change live in this build

// 2. render it (setState / i18n.changeLanguage)

// 3. AFTER it has rendered (in an effect) - LiveRTLView does this for you
completeDirectionChange(isRTL);
```

**Why this order:** the native left↔right swap has no visible effect while the React root is LTR (in LTR, "left" is "start"). So the swap goes on **before** an RTL render and comes off **after** an LTR one, and no frame shows RTL layout without the swap.

## API

| Export | Description |
| --- | --- |
| `LiveRTLView` | `View` with an explicit `direction` (`isRTL` prop). Calls `completeDirectionChange` after each change and on mount. Fills its parent (`flex: 1`) unless you pass `style`. |
| `createLanguageSwitcher(options)` | Returns `switchLanguage(language)`: waits a frame, calls `prepareDirectionChange`, then your `applyLanguage`. Serialized; the last call wins. Options: `isRTL`, `getLanguage`, `applyLanguage`, `onLiveSwitchUnavailable?`. |
| `prepareDirectionChange(nextIsRTL)` | Step 1. Captures Android horizontal scroll positions and, for RTL, applies the native direction. Resolves `false` if the direction must change but can't change live. |
| `completeDirectionChange(isRTL)` | Step 2. After the render: switches the native swap off for LTR, restores scroll positions, and repairs a stored direction that disagrees at startup. |
| `applyLayoutDirection(isRTL)` | Low level: stores the RTL flag (survives restarts), re-applies direction and swap to the running root, updates `I18nManager.isRTL`. Resolves `false` if unavailable or failed. |
| `syncI18nManager(isRTL)` | Writes `isRTL` into `I18nManager.isRTL` / `I18nManager.getConstants()`. Called by `applyLayoutDirection`. |
| `isLiveRTLAvailable()` | `true` when the native module is linked. |
| `getRequestedRTL()` | The direction last asked of the native root. |
| `captureHorizontalScrollPositions()` / `restoreHorizontalScrollPositions()` | Android scroll fix used by the two steps; no-ops on iOS. |

## Checklist for a restart-free app

The restart used to hide everything that reads the direction **once**. After adopting the library, check:

- **React Navigation**: pass `direction` to `NavigationContainer` (v7+), so the stack and tabs follow the language:
  ```tsx
  <NavigationContainer direction={isRTL ? 'rtl' : 'ltr'}>
  ```
- **Themes with per-script fonts**: compute them in `useMemo` with the language as a dependency, not in `useEffect` + `setState` (that's a second full render).
- **Memoize context values**, and use `freezeOnBlur` (react-native-screens) so screens behind the current one update when they are shown again.
- **Component state seeded from the language** (`useState(getLanguage())`): read it from context instead.
- **Module-level snapshots**: `const isRTL = I18nManager.isRTL` or `StyleSheet.create({ … I18nManager.isRTL ? … })` at the top of a file is evaluated once. Find them with:
  ```sh
  grep -rn "I18nManager.isRTL" src node_modules --include=*.js --include=*.ts --include=*.tsx
  ```
  For libraries, a small [patch-package](https://github.com/ds300/patch-package) patch that reads the value lazily (a getter, or separate LTR/RTL style objects) fixes it. Use separate style objects rather than mutating one: Fabric skips diffing a style prop that is the same object reference.
- **Language-specific server data and caches**: key them by language, reload them after a switch, and drop responses requested in the previous language.
- **Over-the-air updates**: a new JS bundle on an old binary has no native module. Check `isLiveRTLAvailable()` / `onLiveSwitchUnavailable` and keep your restart flow there.

## Example app

```sh
yarn
yarn example ios      # or: yarn example android
```

The example switches between English and Arabic, with a horizontal chip strip (Android scroll fix), rows styled with physical `marginLeft`/`marginRight` (the native swap) and a text field whose content survives the switch. It also opens `livertlswitch://lang/ar` and `livertlswitch://lang/en` deep links.

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License

MIT

---

Made with [create-react-native-library](https://github.com/callstack/react-native-builder-bob)
