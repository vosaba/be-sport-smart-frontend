// The translate function the scorecard's pure copy helpers take. Pages pass the static namespace's `t`, wrapped:
//   const { t } = useStaticTranslation();  eventCountText(count, name, (key, options) => t(key, options));
export type Translate = (key: string, options?: Record<string, unknown>) => string;
