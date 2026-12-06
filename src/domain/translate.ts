// The translate function pure copy helpers in src/domain take. Pages pass the static namespace's `t`, wrapped:
//   const { t } = useStaticTranslation();  numberWord(5, (key, options) => t(key, options));
// Without one, helpers fall back to their English defaults (the same words as public/locales/en).
export type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Fills {{name}} placeholders in a default text: the English fallback when no `t` is passed. */
export const defaultsOnly: Translate = (_key, options) => {
  const text = String(options?.defaultValue ?? '');
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, name: string) => String(options?.[name] ?? ''));
};
