// Self-hosted brand fonts (@fontsource): bundled by Vite and served from the app's own origin, so a children's
// site never asks Google for a font. Only the weights the designs load: Barlow 400-700, Barlow Condensed 500-700,
// Courier Prime 400 and 700, Graduate 400, Yellowtail 400. Each file is split by unicode-range, so the browser
// fetches only the subsets a page uses.
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import '@fontsource/graduate/400.css';
import '@fontsource/yellowtail/400.css';

export const vhFontFamilies = ['Graduate', 'Barlow', 'Barlow Condensed', 'Courier Prime', 'Yellowtail'] as const;
