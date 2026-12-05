import { act, render, screen } from "@testing-library/react";
import { SnackbarProvider } from "notistack";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CoreService } from "../services/core-service/CoreService";
import { ComputationResult, MeasureAvailability } from "../services/core-service/interfaces";

import { MeasureValue } from "./interfaces/MeasureValue";
import { useSportStore } from "./SportStore";

vi.mock("../i18", () => import("../test/i18nForTests"));

const height: MeasureValue = {
  name: "height",
  type: "Number",
  availability: MeasureAvailability.NoRestriction,
  options: [],
  value: "150",
};

const lastResults: ComputationResult[] = [{ name: "volleyball", result: 7.5 }];

describe("SportStore.rankSports", () => {
  beforeEach(() => {
    useSportStore.setState({ loading: false, initialized: true, sports: lastResults });
    render(<SnackbarProvider />);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // Bug fix 2026-12-05: a failed evaluation left the sports table spinning forever, with no message.
  it("clears loading, keeps the last results and shows the snackbar when evaluation fails", async () => {
    vi.spyOn(CoreService.prototype, "evaluateSports").mockRejectedValue(new Error("Network Error"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await act(async () => {
      await useSportStore.getState().rankSports([height]).catch(() => undefined);
    });

    const state = useSportStore.getState();
    expect(state.loading).toBe(false);
    expect(state.initialized).toBe(true);
    expect(state.sports).toEqual(lastResults);
    expect(await screen.findByText("Could not update your results. Please try again.")).toBeInTheDocument();
  });

  it("stores the ranked sports and clears loading when evaluation succeeds", async () => {
    const ranked: ComputationResult[] = [{ name: "soccer", result: 3 }, { name: "rowing", result: 9 }];
    vi.spyOn(CoreService.prototype, "evaluateSports").mockResolvedValue(ranked);

    await act(() => useSportStore.getState().rankSports([height]));

    expect(useSportStore.getState()).toMatchObject({ loading: false, initialized: true, sports: ranked });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
