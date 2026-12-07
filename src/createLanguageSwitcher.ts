import { prepareDirectionChange } from './direction';

export type LanguageSwitcherOptions<Language extends string> = {
  /** Whether a language is written right-to-left, e.g. `(lng) => i18n.dir(lng) === 'rtl'`. */
  isRTL: (language: Language) => boolean;
  /** The language currently on screen. */
  getLanguage: () => Language;
  /**
   * Puts a language on screen: persist it, update your i18n library and the state your
   * `LiveRTLView` reads - in one go, so React renders once.
   */
  applyLanguage: (language: Language) => void | Promise<void>;
  /**
   * Called instead of `applyLanguage` when the direction has to change but cannot change live
   * (native module missing, e.g. an old binary running an over-the-air JS update). Typically:
   * persist the language and ask the user to restart.
   */
  onLiveSwitchUnavailable?: (language: Language) => void;
};

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Builds a `switchLanguage(language)` function that runs a complete live switch:
 *
 * 1. waits a frame, so whatever triggered it (a tap, a closing sheet) starts first;
 * 2. prepares the native direction (`prepareDirectionChange`);
 * 3. calls your `applyLanguage`.
 *
 * Switches are serialized: a second call while one runs is applied after it, the last one
 * winning, so rapid taps never interleave.
 */
export function createLanguageSwitcher<Language extends string>(
  options: LanguageSwitcherOptions<Language>
): (language: Language) => Promise<void> {
  let running = false;
  let queued: Language | null = null;

  return async function switchLanguage(language: Language) {
    queued = language;

    if (running) {
      return;
    }

    running = true;

    try {
      await nextFrame();

      while (queued !== null) {
        const target: Language = queued;
        queued = null;

        if (target === options.getLanguage()) {
          continue;
        }

        if (!(await prepareDirectionChange(options.isRTL(target)))) {
          options.onLiveSwitchUnavailable?.(target);
          continue;
        }

        await options.applyLanguage(target);
      }
    } finally {
      running = false;
    }
  };
}
