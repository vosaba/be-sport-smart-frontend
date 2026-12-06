import { isAxiosError } from "axios";
import { enqueueSnackbar } from "notistack";

import { StaticNamespace } from "../constants/LocalizationConstants";
import i18n from "../i18";

import { apiErrorMessage, isOfflineError, isSignedOutError } from "./apiErrors";

const t = (key: string, options?: Record<string, unknown>): string => i18n.t(key, { ns: StaticNamespace, ...options });

/** An answer from the API (or a SaveError mapped from one), as opposed to a bug or a plain Error. */
const fromApi = (error: unknown): boolean =>
  isAxiosError(error) || (typeof error === "object" && error !== null && typeof (error as { kind?: unknown }).kind === "string");

/**
 * Shown when an evaluation request fails; the caller keeps the last results (B0 fix). The sport ranking and the metric
 * widgets can fail together, so identical messages are shown once. G6-C7: the message is the short one for the
 * failure (src/helpers/apiErrors.ts), never the server's text; a 5xx or a failure that isn't an API answer keeps B0's
 * "Could not update your results". No snackbar when offline (the offline banner says so) or signed out (the
 * session-expired dialog does).
 */
export const notifyEvaluationFailed = (error: unknown): void => {
  console.error("Evaluation failed", error);
  if (fromApi(error) && (isOfflineError(error) || isSignedOutError(error))) return;
  const message = fromApi(error) && !isServerError(error)
    ? apiErrorMessage(error, t)
    : t("sport.rank.alerts.evaluationFailed");
  enqueueSnackbar(message, { variant: "error", preventDuplicate: true });
};

function isServerError(error: unknown): boolean {
  if (isAxiosError(error)) return (error.response?.status ?? 0) >= 500;
  return (error as { kind?: unknown }).kind === "server";
}
