import { ChartLine as ChartLineIcon } from "@phosphor-icons/react/dist/ssr/ChartLine";
import * as React from "react";
import { useState } from "react";

import { notifyEvaluationFailed } from "../../../helpers/evaluationErrorHelpers";
import withMeasureValueChanges from "../../../hooks/WithMeasureValues";
import { CoreService } from "../../../services/core-service/CoreService";
import { ComputationResult } from "../../../services/core-service/interfaces";
import { MeasureValue } from "../../../stores/interfaces/MeasureValue";

import { MeasureValuesChangeHandler } from "./interfaces/MeasureValuesChangeHandler";
import { TrendWidget, TrendWidgetProps } from "./TrendWidget";

const GrowthVelocityWidget = React.forwardRef<MeasureValuesChangeHandler>((_, ref) => {
  const [trendWidgetProps, setTrendWidgetProps] = useState<TrendWidgetProps>({
    name: "Growth Velocity",
    loading: false,
    value: undefined,
    measure: "(cm/year)",
    diff: undefined,
    trend: "trendUp",
    trendColor: "success",
    icon: ChartLineIcon,
    iconColor: "primary",
    description: "Height gain per year"
  });

  React.useImperativeHandle(ref, () => ({
    async onMeasureValuesChange(coreService: CoreService, measureValues: MeasureValue[]) {
      setTrendWidgetProps({...trendWidgetProps, loading: true});

      let metrics: ComputationResult[];
      try {
        metrics = await coreService.evaluateMetrics(measureValues, ["height_at_18"]);
      } catch (error) {
        // Keep the last value and stop loading.
        setTrendWidgetProps({...trendWidgetProps, loading: false});
        notifyEvaluationFailed(error);
        return;
      }

      const heightAt18 = (metrics[0]?.result ?? NaN);
      const height = measureValues.find(x => x.name === "height")?.value;
      const age = measureValues.find(x => x.name === "age")?.value;
      const allDataProvided = !!(height) && !!(age) && !isNaN(heightAt18);
      const newTrendWidgetProps = {... trendWidgetProps, ... {
        loading: false,
        value: allDataProvided ? ((heightAt18 - Number(height)) / (18 - Number(age))).toFixed(2) : undefined,
        diff: `${age ?? '?'} - 18`
      }};

      setTrendWidgetProps(newTrendWidgetProps);
    }
  }));
  
  return (
    <TrendWidget { ...trendWidgetProps }/>
  );
});

export default withMeasureValueChanges(GrowthVelocityWidget, ["height", "age", "gender"]);
