import { create } from "zustand";

import { notifyEvaluationFailed } from "../helpers/evaluationErrorHelpers";
import { CoreService } from "../services/core-service/CoreService";
import { ComputationResult } from "../services/core-service/interfaces";

import { MeasureValue } from "./interfaces/MeasureValue";

type State = {
  loading: boolean;
  initialized: boolean;
  sports: ComputationResult[];
};

type Actions = {
  rankSports: (measureValues: MeasureValue[]) => Promise<void>;
};

type SportStore = State & Actions;

const initialValues: State = {
  loading: true,
  initialized: false,
  sports: []
};

const coreService = new CoreService();

export const useSportStore = create<SportStore>()(
  (set) => ({
    ...initialValues,
    rankSports: async (measureValues: MeasureValue[]): Promise<void> => {
      set({ loading: true });

      try {
        const sports = await coreService.evaluateSports(measureValues);

        set({ sports, loading: false, initialized: true });
      } catch (error) {
        // Keep the last results; stop loading so the table does not spin forever.
        set({ loading: false, initialized: true });
        notifyEvaluationFailed(error);
      }
    }
  })
);
