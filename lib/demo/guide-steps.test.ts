import { expect, it } from "vitest";
import {
  guideView,
  previewChange,
  STEPS,
} from "@/components/project/flow/guide-steps";
import { adopt, applyTasks, newCase, register, TODAY } from "./meeting-flow";
import type { Case } from "./meeting-flow";

const start = (): Case => ({
  ...newCase("1", "교육", true),
  guided: true,
  guideStep: "memo",
});
const finishFirst = (c: Case) =>
  applyTasks(
    c,
    c.tasks.map((t, i) =>
      i ? t : { ...t, state: "completed" as const, completedOn: TODAY },
    ),
    "완료",
  );

it("needs the real action before each step can be left", () => {
  let c = start();
  const see = (id: string, page: number) => {
    c = { ...c, guideStep: id };
    const v = guideView(c, page);
    expect(v.id).toBe(id);
    return v;
  };
  expect(see("memo", 0).canNext).toBe(true);
  expect(see("register", 0)).toMatchObject({
    canNext: false,
    target: "register",
  });
  c = register(c);
  expect(guideView(c, 0).canNext).toBe(true);
  expect(see("complete", 1).canNext).toBe(false);
  c = finishFirst(c);
  expect(guideView(c, 1).canNext).toBe(true);
  expect(see("preview", 2).canNext).toBe(false);
  c = previewChange(c);
  expect(guideView(c, 2).canNext).toBe(true);
  // The explanation follows the numbers in the table.
  expect(see("adopt", 2).body).toContain("0건에서 1건으로 늘어납니다");
  c = adopt(c, "B", c.reason!);
  expect(guideView(c, 2).canNext).toBe(true);
  expect(see("source", 3).canNext).toBe(false);
  expect(guideView(c, 3, true).canNext).toBe(true);
  expect(see("check", 3).canNext).toBe(false);
  c = { ...c, reviewed: true };
  expect(see("keep", 3).canNext).toBe(false);
});

it("continues a case saved before the step field existed", () => {
  const { guideStep: _, ...old } = finishFirst(register(start()));
  void _;
  expect(guideView(old, 2).id).toBe("preview");
  expect(guideView({ ...old, guideStep: "unknown" }, 2).id).toBe("preview");
});

it("skips every finished step when the page menu is used", () => {
  const c = { ...finishFirst(register(start())), guideStep: "register" };
  expect(guideView(c, 2).id).toBe("preview");
  expect(guideView(c, 0).id).toBe("register");
});

it("falls back when the data for a step is gone", () => {
  expect(guideView({ ...start(), guideStep: "keep" }, 0).id).toBe("register");
  const c = finishFirst(register(start()));
  expect(guideView({ ...c, guideStep: "adopt" }, 2).id).toBe("preview");
  expect(guideView({ ...c, guideStep: "keep" }, 3).id).toBe("check");
});

it("keeps every card to one short title and at most two sentences", () => {
  for (const s of STEPS) {
    let c: Case = { ...start(), guideStep: s.id };
    if (s.no > 3) c = finishFirst(register(c));
    if (s.id === "complete") c = register(start());
    if (s.id === "adopt") c = previewChange(c);
    if (s.id === "keep") c = { ...c, reviewed: true };
    const v = guideView({ ...c, guideStep: s.id }, s.stage);
    expect(v.id).toBe(s.id);
    expect(v.title.length).toBeLessThan(30);
    expect(v.body.match(/니다\.|시다\.|세요\./g)!.length).toBeLessThan(3);
  }
});
