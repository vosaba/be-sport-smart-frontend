import { enqueueSnackbar } from "notistack";

import { StaticNamespace } from "../constants/LocalizationConstants";
import i18n from "../i18";

// Shown when an evaluation request fails. The sport ranking and the metric widgets can fail together,
// so identical messages are shown once.
export const notifyEvaluationFailed = (error: unknown): void => {
  console.error("Evaluation failed", error);
  enqueueSnackbar(i18n.t("sport.rank.alerts.evaluationFailed", { ns: StaticNamespace }), {
    variant: "error",
    preventDuplicate: true
  });
};
