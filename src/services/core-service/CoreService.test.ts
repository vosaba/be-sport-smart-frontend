import { afterEach, describe, expect, it, vi } from "vitest";

import { MeasureValue } from "../../stores/interfaces/MeasureValue";
import { RestServiceBase } from "../RestService";

import { CoreService } from "./CoreService";
import { MeasureAvailability } from "./interfaces";

const measure = (name: string, value?: string): MeasureValue => ({
  name,
  value,
  type: "Number",
  availability: MeasureAvailability.NoRestriction,
  options: [],
});

// Bug fix 2026-12-05 (getMeasureValuesDictionary): unanswered measures used to be sent as "", which the
// backend rejected. Blank values are now left out of the request.
describe("CoreService measure values", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const values = [
    measure("height", "150"),
    measure("weight", ""),
    measure("wing_span", "   "),
    measure("age"),
    measure("gender", "Female"),
  ];

  it("evaluateSports sends only the answered measures", async () => {
    const post = vi.spyOn(RestServiceBase.prototype, "post").mockResolvedValue([]);

    await new CoreService().evaluateSports(values);

    expect(post).toHaveBeenCalledWith("evaluateComputations", expect.objectContaining({
      type: "Sport",
      measureValues: { height: "150", gender: "Female" },
    }));
  });

  it("evaluateMetrics sends only the answered measures", async () => {
    const post = vi.spyOn(RestServiceBase.prototype, "post").mockResolvedValue([]);

    await new CoreService().evaluateMetrics(values, ["bmi"]);

    expect(post).toHaveBeenCalledWith("evaluateComputations", {
      type: "Metric",
      names: ["bmi"],
      measureValues: { height: "150", gender: "Female" },
    });
  });
});
