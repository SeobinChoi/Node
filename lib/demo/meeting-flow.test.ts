import { expect, it } from "vitest";
import {
  newCase,
  register,
  applyTasks,
  taskList,
  checkedProposal,
  weekEnd,
  reportData,
  adopt,
  TODAY,
  EXAMPLE,
} from "./meeting-flow";
import { evaluateOpsRadar } from "./evaluate-ops-radar";
import { buildOpsRadarActionQueue } from "./ops-radar-actions";
import { buildOpsRadarReport } from "./export-ops-radar";
import { sourceText } from "./ops-radar-review";
import type { DemoTask } from "./ops-radar-types";

const fixture = () => register(newCase("1", "교육", true));
const cases = [
  "회의실 예약",
  "참석자 명단 확정",
  "장소 공지",
  "명찰 인쇄",
  "자료집 수량 확정",
].map(
  (title, i): DemoTask => ({
    title,
    id: "ABCDE"[i],
    owner: "행정팀",
    risk: "medium",
    state: "open",
    dueDate: "2026-09-0" + (i < 2 ? 5 : 8),
    dependencies: i < 2 ? [] : [i === 2 ? "A" : "B"],
  }),
);
const analyze = (tasks: DemoTask[]) =>
  evaluateOpsRadar({ tasks, today: "2026-09-06" });
it("uses a single lead and two descendants across queue, summary, evidence and reversed input", () => {
  for (const tasks of [cases, [...cases].reverse()]) {
    const result = analyze(tasks);
    expect(buildOpsRadarActionQueue(result)[0]).toMatchObject({
      taskId: "B",
      impactCount: 2,
    });
    expect(buildOpsRadarReport(result).summary).toContain("참석자 명단 확정");
    expect(sourceText(result)).toContain("후속 영향 2건 (참석자 명단 확정");
  }
});
it("breaks ties by earliest due date and then ID, drops completed leaders", () => {
  const tied = cases
    .map((t) => (t.id === "E" ? { ...t, dependencies: [] } : t))
    .reverse();
  expect(analyze(tied).bottlenecks[0].taskId).toBe("A");
  expect(
    analyze(
      tied.map((t) => (t.id === "B" ? { ...t, dueDate: "2026-09-03" } : t)),
    ).bottlenecks[0].taskId,
  ).toBe("B");
  expect(
    analyze(
      cases.map((t) =>
        ["A", "B"].includes(t.id) ? { ...t, state: "completed" } : t,
      ),
    ).bottlenecks,
  ).toHaveLength(0);
});
it("rejects missing owners, duplicate registration, and stale candidate lists", () => {
  const c = fixture();
  expect(c.tasks).toHaveLength(2);
  expect(() => register(c)).toThrow();
  expect(() => register({ ...c, method: "메모 수정 중" })).toThrow();
  expect(() =>
    register({
      ...c,
      candidates: [{ ...c.candidates[2], owner: "", selected: true }],
    }),
  ).toThrow();
  expect(() =>
    register({
      ...c,
      candidates: [{ ...c.candidates[0], candidateId: "other" }],
    }),
  ).toThrow();
});
it("rejects partial bulk writes, duplicate ids, cycles, invalid dates and missing tasks", () => {
  const [a, b] = fixture().tasks;
  for (const input of [
    [a, a],
    [{ ...a, dueDate: "2026-02-29" }],
    [{ ...a, dependencies: [b.id] }],
    [
      { ...a, dependencies: [b.id] },
      { ...b, dependencies: [a.id] },
    ],
    Array.from({ length: 17 }, (_, i) => ({
      ...a,
      id: "T-" + (100 + i),
      candidateId: String(i),
    })),
  ])
    expect(taskList.safeParse(input).success).toBe(false);
});
it("blocks an unfinished predecessor when closing or reopening", () => {
  const c = fixture();
  expect(() =>
    applyTasks(
      c,
      [
        c.tasks[0],
        {
          ...c.tasks[1],
          state: "completed",
          completedOn: TODAY,
          dependencies: ["T-001"],
        },
      ],
      "",
    ),
  ).toThrow();
});
it("keeps tentative changes out of the weekly report and rejects stale adoption", () => {
  const c = fixture();
  const draft = {
    base: c.version,
    a: c.tasks,
    b: c.tasks.map((t) => ({ ...t, dueDate: "2026-12-01" })),
  };
  const d = { ...c, draft };
  expect(reportData(d).body).not.toContain("2026-12-01");
  expect(() => adopt({ ...d, version: 8 }, "B", "테스트")).toThrow();
  expect(reportData(adopt(d, "B", "채택")).body).toContain("2026-12-01");
  expect(adopt(d, "A", "유지").tasks).toEqual(c.tasks);
});
it("respects weekly boundaries, exclusion, reopening and retained decisions", () => {
  expect(weekEnd("2026-12-07")).toBe(TODAY);
  expect(weekEnd("2026-12-08")).toBe("");
  let c = fixture();
  c = applyTasks(
    c,
    c.tasks.map((t, i) => ({
      ...t,
      state: "completed",
      completedOn: i ? TODAY : "2026-12-06",
    })),
    "",
  );
  expect(reportData(c).done.map((t) => t.id)).toEqual(["T-002"]);
  expect(reportData(c).body).not.toContain("홍보물");
  for (let i = 0; i < 6; i++)
    c = adopt(
      { ...c, draft: { a: c.tasks, b: c.tasks, base: c.version } },
      "A",
      String(i),
    );
  expect(c.decisions.map((x) => x.reason)).toEqual(["5", "4", "3", "2", "1"]);
});
it("keeps unsupported owners, cross-line dates and ambiguous dates unconfirmed", () => {
  for (const dueDate of ["2026-12-15", "내일", "2026-02-30", ""]) {
    expect(
      checkedProposal(EXAMPLE, {
        title: "안내문 작성",
        owner: "홍보팀",
        dueDate,
      }),
    ).toMatchObject({ selected: false, dueDate: "", owner: "" });
  }
});
