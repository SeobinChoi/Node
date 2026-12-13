import { expect, it } from "vitest";
import { evaluateOpsRadar } from "./evaluate-ops-radar";
import { OPS_RADAR_SCENARIOS, OPS_RADAR_TODAY } from "./ops-radar-scenario";
import { editableTasks, reportSources, reviewChanges, sourceText } from "./ops-radar-review";

const evaluate = (tasks = OPS_RADAR_SCENARIOS[0].tasks) => evaluateOpsRadar({ tasks, today: OPS_RADAR_TODAY });

for (const scenario of OPS_RADAR_SCENARIOS) {
  it(`reproduces ${scenario.id} with matching metric sources and downstream sets`, () => {
    const a = evaluate(scenario.tasks);
    expect(evaluate(editableTasks(a))).toEqual(a);
    expect(reportSources(a).slice(0, 3).map(row => row.items.length)).toEqual([a.metrics.highRisk, a.metrics.delayed, a.metrics.reportReady]);
    // Reference closure from predecessors, independent of the downstream traversal.
    const ancestors = new Map(scenario.tasks.map(t => [t.id, new Set(t.dependencies)]));
    for (const pivot of ancestors.keys()) {
      for (const ids of ancestors.values()) {
        if (ids.has(pivot)) ancestors.get(pivot)?.forEach(id => ids.add(id));
      }
    }
    for (const task of a.tasks) {
      const expected = scenario.tasks.filter(t => ancestors.get(t.id)?.has(task.id)).map(t => t.id);
      expect([...task.downstreamIds].sort()).toEqual(expected.sort());
    }
    const lead = a.bottlenecks[0];
    if (lead) expect(reportSources(a)[3].items).toHaveLength(lead.impactCount);
  });
}

it("separates input and propagated changes and preserves the original", () => {
  const a = evaluate();
  const tasks = editableTasks(a);
  tasks[0].state = "completed";
  const b = evaluate(tasks);
  expect(reviewChanges(a, b).map(c => c.id)).toEqual(["checklist", "approval"]);
  expect(a.tasks[0].state).toBe("open");
  expect(sourceText(b)).toContain("지연 0건");
  expect(sourceText(b)).toContain("후속 영향 3건");
  tasks[1].dependencies.length = 0;
  expect(a.tasks[1].dependencies).toEqual(["checklist"]);
});

it("records edits even without metric changes", () => {
  const a = evaluate();
  const tasks = editableTasks(a);
  tasks[0].owner = "검토반";
  const b = evaluate(tasks);
  expect(b.metrics).toEqual(a.metrics);
  expect(reviewChanges(a, b)[0].fields[0]).toContain("검토반");
  expect(reviewChanges(b, b)).toHaveLength(0);
});
