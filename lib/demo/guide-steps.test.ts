import { expect, it } from "vitest";
import {
  guideView,
  previewChange,
  STEPS,
} from "@/components/project/flow/guide-steps";
import {
  adopt,
  applyTasks,
  evaluate,
  newCase,
  register,
  TODAY,
} from "./meeting-flow";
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
  const a = evaluate(c.draft!.a).metrics;
  const b = evaluate(c.draft!.b).metrics;
  expect(a).toMatchObject({ delayed: 1, reportReady: 1 });
  expect(b).toMatchObject({ delayed: 0, reportReady: 2 });
  expect(b.highRisk).toBeLessThanOrEqual(a.highRisk);
  expect(c.reason).toBe("편집팀과 협의해 마감일 조정");
  expect(see("adopt", 2)).toMatchObject({
    target: "adopt",
    body:
      "A는 지금 그대로, B는 바꾼 뒤입니다. B를 고르면 마감이 지난 업무(기한 경과)가 1건에서 0건으로 줄고, " +
      "보고할 수 있는 업무(보고 가능)는 1건에서 2건으로 늘어납니다.",
  });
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

it("never claims an improvement the numbers do not show", () => {
  const adoptWith = (from: string, to: string) => {
    const c = finishFirst(register(start()));
    const tasks = (dueDate: string) =>
      c.tasks.map((t) => (t.id === "T-002" ? { ...t, dueDate } : t));
    return guideView(
      {
        ...c,
        guideStep: "adopt",
        tasks: tasks(from),
        reason: "사유",
        draft: { base: c.version, a: tasks(from), b: tasks(to) },
      },
      2,
    );
  };
  // Cases saved with the previous sample made B worse.
  const worse = adoptWith("2026-12-15", "2026-12-10");
  expect(worse.target).toBe("keep-current");
  expect(worse.title).toContain("A안 채택");
  expect(worse.body).toContain("0건에서 1건으로 늘고");
  expect(worse.body).toContain("2건에서 1건으로 줄어듭니다");
  const same = adoptWith("2026-12-15", "2026-12-17");
  expect(same.target).toBe("adopt");
  expect(same.body).toContain("표의 숫자는 그대로입니다");
});

it("words the sample change for whatever task and date it finds", () => {
  const base = finishFirst(register(start()));
  const body = (dueDate: string, owner = "편집팀") => {
    const c = {
      ...base,
      guideStep: "preview",
      tasks: base.tasks.map((t) =>
        t.id === "T-002" ? { ...t, dueDate, owner } : t,
      ),
    };
    return guideView(c, 2).body;
  };
  expect(body("2026-12-12")).toContain(
    "마감이 지난 ‘자료집 교정’의 마감일을 편집팀과 협의해 12월 12일에서 12월 15일로 미룬다고",
  );
  expect(body("2026-12-15")).not.toContain("마감이 지난");
  expect(body("2026-12-20", "담당자")).toContain(
    "담당자와 협의해 12월 20일에서 12월 15일로 앞당긴다고",
  );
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
