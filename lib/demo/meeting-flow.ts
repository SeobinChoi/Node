import { z } from "zod";
import { evaluateOpsRadar } from "./evaluate-ops-radar";
import type { DemoTask } from "./ops-radar-types";

export const TODAY = "2026-12-13";
export const EXAMPLE = [
  "안내문 작성 | 교육팀 | 2026-12-11",
  "자료집 교정 | 편집팀 | 2026-12-12",
  "홍보물 추가 제작 검토 | 홍보팀 | 2026-12-17",
].join("\n");

const line = z
  .string()
  .trim()
  .min(1)
  .max(90)
  .regex(/^[^\r\n]+$/);
const taskSchema = z.object({
  id: z.string().regex(/^T-[0-9]{3,5}$/),
  title: line,
  owner: line,
  dueDate: z.iso.date(),
  risk: z.enum(["low", "medium", "high"]),
  state: z.enum(["open", "completed", "approval_pending"]),
  dependencies: z.array(z.string()).max(15),
  source: z.string().min(1).max(4000),
  completedOn: z.iso.date().optional(),
  candidateId: z.string().min(1).max(100),
});
export const taskList = z
  .array(taskSchema)
  .max(16)
  .superRefine((tasks, ctx) => {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const reject = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      byId.size !== tasks.length ||
      new Set(tasks.map((t) => t.candidateId)).size !== tasks.length
    )
      reject("중복된 업무입니다.");
    for (const t of tasks) {
      if ((t.state === "completed") !== !!t.completedOn)
        reject("완료일을 확인하세요.");
      if (
        new Set(t.dependencies).size !== t.dependencies.length ||
        t.dependencies.some((id) => !byId.has(id))
      )
        reject("선행 업무를 확인하세요.");
      if (
        t.state === "completed" &&
        t.dependencies.some((id) => byId.get(id)?.state !== "completed")
      )
        reject("선행 업무를 먼저 완료하거나 후속 업무를 먼저 재개하세요.");
    }
    if (
      evaluateOpsRadar({ tasks, today: TODAY }).tasks.some(
        (t) => t.status === "error",
      )
    )
      reject("선행 관계가 순환합니다.");
  });

export type Item = z.infer<typeof taskSchema>;
export type Candidate = Pick<
  Item,
  "title" | "owner" | "dueDate" | "source" | "candidateId"
> & { selected: boolean };
export type Choice = {
  a: Item[];
  b: Item[];
  reason: string;
  choice: "A" | "B";
  at: string;
  version: number;
};
export type Draft = { base: number; a: Item[]; b: Item[] };
export interface Case {
  guided?: boolean;
  // Tutorial step being explained. Missing on cases saved before it existed.
  guideStep?: string;
  id: string;
  name: string;
  memo: string;
  candidates: Candidate[];
  method: string;
  version: number;
  tasks: Item[];
  decisions: Choice[];
  draft?: Draft;
  reports: { title: string; text: string; version: number; at: string }[];
  note: string;
  reviewed: boolean;
  log: string[];
  format: string;
  monday: string;
  selectedId?: string;
  filter: string;
  person: string;
  nextId: number;
  editing?: Item;
  reason?: string;
  changed: boolean;
}
export const formats = ["주간보고", "상황보고", "조치계획"];
export function newCase(id: string, name: string, example = false): Case {
  return {
    id,
    name,
    memo: example ? EXAMPLE : "",
    candidates: example ? fromLines(EXAMPLE) : [],
    method: example ? "합성 예시" : "직접 입력",
    version: 0,
    nextId: 1,
    tasks: [],
    decisions: [],
    reports: [],
    note: "",
    reviewed: false,
    log: [],
    format: formats[0],
    monday: "2026-12-07",
    filter: "전체",
    person: "전체",
    changed: false,
  };
}
export function fromLines(memo: string): Candidate[] {
  return memo
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((source, index) => {
      const [title, owner = "", due = ""] = source
        .split("|")
        .map((s) => s.trim());
      return {
        candidateId: crypto.randomUUID(),
        source,
        title,
        owner,
        dueDate: z.iso.date().safeParse(due).success ? due : "",
        selected: memo === EXAMPLE && index < 2,
      };
    });
}

export function register(c: Case) {
  if (c.method === "메모 수정 중")
    throw new Error("수정한 메모로 후보를 다시 만들어 주세요.");
  const selected = c.candidates.filter(
    (i) => i.selected && !c.tasks.some((t) => t.candidateId === i.candidateId),
  );
  if (!selected.length) throw new Error("새로 등록할 후보를 선택하세요.");
  if (c.tasks.length + selected.length > 16)
    throw new Error("사례당 최대 16건입니다. 선택을 줄여 주세요.");
  const signatures = [...c.tasks, ...selected].map((i) =>
    JSON.stringify([i.title.trim(), i.owner.trim(), i.dueDate]),
  );
  if (new Set(signatures).size !== signatures.length)
    throw new Error("같은 업무명·담당·기한이 중복됩니다.");
  const added = selected.map(
    (item, index): Item => ({
      ...item,
      id: "T-" + String(c.nextId + index).padStart(3, "0"),
      state: "open",
      risk: "medium",
      dependencies: [],
    }),
  );
  return applyTasks(
    { ...c, nextId: c.nextId + added.length },
    [...c.tasks, ...added],
    added.length + "건 등록",
  );
}
export function applyTasks(c: Case, tasks: Item[], message: string): Case {
  if (c.editing)
    throw new Error(
      "사후조치에서 편집 중인 업무를 먼저 저장하거나 취소하세요.",
    );
  if (c.draft)
    throw new Error(
      "과업상황에서 검토 중인 수정안을 먼저 채택하거나 취소하세요.",
    );
  const result = taskList.safeParse(tasks);
  if (!result.success) {
    const error = result.error.issues.find((i) => i.code === "custom");
    throw new Error(
      error?.message || "업무명, 담당, 기한, 근거를 모두 확인하세요.",
    );
  }
  return {
    ...c,
    person: result.data.some((t) => t.owner === c.person) ? c.person : "전체",
    tasks: result.data,
    version: c.version + 1,
    reviewed: false,
    changed: true,
    log: [message, ...c.log].slice(0, 40),
  };
}
export function adopt(c: Case, choice: Choice["choice"], reason: string): Case {
  const d = c.draft;
  if (!d || d.base !== c.version || !reason.trim())
    throw new Error("기준 버전과 채택 사유를 확인하세요.");
  const record = {
    a: d.a,
    b: d.b,
    choice,
    reason,
    version: c.version,
    at: new Date().toISOString(),
  };
  return {
    ...applyTasks(
      { ...c, reason: "", draft: undefined },
      choice === "A" ? d.a : d.b,
      choice + "안 채택 · " + reason,
    ),
    decisions: [record, ...c.decisions].slice(0, 5),
  };
}
// Counts typed by hand cannot be traced to a task, so they block the review.
export const hasTypedCounts = (note: string) => /\d+\s*(건|명|개|%|회)/.test(note);
export const evaluate = (tasks: DemoTask[]) =>
  evaluateOpsRadar({ tasks, today: TODAY });
export function weekEnd(monday: string) {
  if (!z.iso.date().safeParse(monday).success) return "";
  const day = new Date(monday + "T00:00:00Z");
  if (day.getUTCDay() !== 1) return "";
  day.setUTCDate(day.getUTCDate() + 6);
  return day.toISOString().slice(0, 10);
}
export function reportData(c: Case) {
  const end = weekEnd(c.monday);
  const weekly = c.format === formats[0];
  const done = c.tasks.filter(
    (t) =>
      t.state === "completed" &&
      t.completedOn &&
      (!weekly || (t.completedOn >= c.monday && t.completedOn <= end)),
  );
  const open = c.tasks.filter((t) => t.state !== "completed");
  const lead = evaluate(c.tasks).bottlenecks[0];
  const task = c.tasks.find((t) => t.id === lead?.taskId);
  const lines = (items: Item[]) =>
    items.map(
      (i) =>
        `[${i.id}] ${i.title} · ${i.owner} · 기한 ${i.dueDate}${i.completedOn ? " · 완료 " + i.completedOn : ""}`,
    );
  const pending =
    c.format === "조치계획"
      ? [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      : open;
  const body = [
    c.name + " · " + c.format + " · v" + c.version,
    "모의 기준일 " +
      TODAY +
      (weekly ? "   |   기간 " + c.monday + " ~ " + end : ""),
    "",
    (weekly ? "기간 중 완료 " : "완료 ") +
      done.length +
      "건 · 기준일 미완료 " +
      open.length +
      "건",
    task && lead
      ? `대표 병목 [${task.id}] ${task.title} · 후속 영향 ${lead.impactCount}건`
      : "대표 병목 없음",
    "",
    c.format === "조치계획" ? "[조치 순서 · 기한순]" : "[미완료]",
    ...lines(pending),
    "",
    "[완료]",
    ...lines(done),
    "",
    "[검토 의견]",
    c.note.trim() || "없음",
  ].join("\n");
  return { done, open, body };
}

export function checkedProposal(
  memo: string,
  t: { title: string; owner?: string; dueDate?: string },
): Candidate {
  const source =
    memo.split("\n").find((line) => line.includes(t.title.trim())) || memo;
  const verified =
    source.includes(t.title.trim()) &&
    (source !== memo || !memo.includes("\n"));
  return {
    candidateId: crypto.randomUUID(),
    title: t.title.slice(0, 90),
    source,
    owner: verified && t.owner && source.includes(t.owner) ? t.owner : "",
    dueDate:
      verified &&
      t.dueDate &&
      source.includes(t.dueDate) &&
      z.iso.date().safeParse(t.dueDate).success
        ? t.dueDate
        : "",
    selected: false,
  };
}

export function canClose(tasks: DemoTask[], task: DemoTask) {
  return task.dependencies.every((id) =>
    tasks.some((t) => t.id === id && t.state === "completed"),
  );
}
