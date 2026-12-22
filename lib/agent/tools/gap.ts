import { z } from "zod";
import { GeneralizationGap, independence, PerformanceCounts } from "../../contracts/agent";

export const toolName = "calculate_generalization_gap";
export const GapInput = z.strictObject({
  school: PerformanceCounts.nullable(),
  home: PerformanceCounts.nullable(),
});

export function calculate_generalization_gap(input: unknown): GeneralizationGap {
  const data = GapInput.parse(input);
  const school = independence(data.school);
  const home = independence(data.home);
  const points = school === null || home === null ? null : school - home;
  return GeneralizationGap.parse({
    school, home, points, available: points !== null,
    direction: points === null ? "unknown" : points > 0 ? "school" : points < 0 ? "home" : "equal",
  });
}
