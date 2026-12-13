import type { DemoTask, EvaluationResult, EvaluatedTask } from "./ops-radar-types";
import { OPS_RADAR_TODAY } from "./ops-radar-scenario";

const risk = { low: "낮음", medium: "보통", high: "높음" };
const state = { open: "진행 중", approval_pending: "승인 대기", completed: "완료" };
const status = { ready: "진행 가능", blocked: "선행 대기", approval_wait: "승인 대기", delayed: "지연", completed: "완료", error: "관계 오류" };

export function editableTasks(result: EvaluationResult): DemoTask[] {
  return result.tasks.map(({ id, title, owner, dueDate, risk, state, dependencies }) =>
    ({ id, title, owner, dueDate, risk, state, dependencies: [...dependencies] }));
}

export function reviewChanges(a: EvaluationResult, b: EvaluationResult) {
  const left = new Map(a.tasks.map(t => [t.id, t]));
  const right = new Map(b.tasks.map(t => [t.id, t]));
  const changes: { id: string; title: string; fields: string[] }[] = [];
  const names = (t: DemoTask, map: Map<string, EvaluatedTask>) =>
    t.dependencies.map(id => map.get(id)?.title || id).join(", ") || "없음";
  for (const id of new Set([...left.keys(), ...right.keys()])) {
    const old = left.get(id);
    const next = right.get(id);
    const fields: string[] = [];
    const diff = (label: string, x: string, y: string) => {
      if (x !== y) fields.push(`${label} ${x || "미입력"} → ${y || "미입력"}`);
    };
    if (!old || !next) fields.push(old ? "업무 삭제" : "업무 추가");
    else {
      diff("업무명", old.title, next.title);
      diff("담당", old.owner, next.owner);
      diff("기한", old.dueDate, next.dueDate);
      diff("위험도", risk[old.risk], risk[next.risk]);
      diff("상태", state[old.state], state[next.state]);
      if (JSON.stringify([...old.dependencies].sort()) !== JSON.stringify([...next.dependencies].sort())) {
        fields.push(`선행 ${names(old, left)} → ${names(next, right)}`);
      }
      diff("평가", status[old.status], status[next.status]);
    }
    if (fields.length) changes.push({ id, title: next?.title || old?.title || "제목 없음", fields });
  }
  return changes;
}

export function reportSources(result: EvaluationResult) {
  const { tasks, bottlenecks } = result;
  const lead = tasks.find(t => t.id === bottlenecks[0]?.taskId);
  return [
    { label: "고위험", rule: "위험도가 높고 미완료", items: tasks.filter(t => t.risk === "high" && t.status !== "completed") },
    { label: "지연", rule: "기준일보다 기한이 앞선 미완료 업무", items: tasks.filter(t => t.status === "delayed") },
    { label: "보고 가능", rule: "진행 가능 또는 완료", items: tasks.filter(t => t.status === "ready" || t.status === "completed") },
    ...(lead ? [{ label: "후속 영향", rule: `${lead.title} 이후 연결된 업무 (중복 제외)`, items: tasks.filter(t => lead.downstreamIds.includes(t.id)) }] : []),
  ];
}

export function sourceText(result: EvaluationResult) {
  return [`[수치 근거 · 모의 기준일 ${OPS_RADAR_TODAY}]`, ...reportSources(result).map(row =>
    `${row.label} ${row.items.length}건 (${row.rule}) - ${row.items.map(t => t.title || "제목 없음").join(", ") || "해당 없음"}`
  )].join("\n");
}
