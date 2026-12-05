import i18n from "i18next";

import staticEn from "../../public/locales/en/translate.json";
import { StaticNamespace } from "../constants/LocalizationConstants";

// The app's i18n instance loads translations over HTTP; tests use this one instead, with the static
// English translations loaded up front:  vi.mock("<path to>/i18", () => import("<path to>/test/i18nForTests"))
const i18nForTests = i18n.createInstance();

void i18nForTests.init({
  lng: "en",
  fallbackLng: "en",
  ns: [StaticNamespace],
  resources: { en: { [StaticNamespace]: staticEn } },
  initImmediate: false,
  interpolation: { escapeValue: false },
});

export default i18nForTests;
