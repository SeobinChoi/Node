"use client";

import { useMemo, useState } from "react";
import { PublicDemoHeader } from "@/components/project/PublicDemoHeader";
import { evaluateOpsRadar } from "@/lib/demo/evaluate-ops-radar";
import { buildOpsRadarActionQueue, removeOpsRadarTask } from "@/lib/demo/ops-radar-actions";
import { DEFAULT_OPS_RADAR_SCENARIO_ID, OPS_RADAR_SCENARIOS, OPS_RADAR_TODAY, freshOpsRadarScenario, opsRadarScenarioById } from "@/lib/demo/ops-radar-scenario";
import type { DemoTask } from "@/lib/demo/ops-radar-types";
import type { OpsRadarSnapshot } from "@/lib/demo/ops-radar-snapshot";
import { OpsRadarDetailPanel } from "./OpsRadarDetailPanel";
import { OpsRadarGraph } from "./OpsRadarGraph";
import { OpsRadarMetrics } from "./OpsRadarMetrics";
import { editableTasks } from "@/lib/demo/ops-radar-review";
import { OpsRadarReview } from "./OpsRadarReview";
import { OpsRadarReport } from "./OpsRadarReport";
import { OpsRadarStorage } from "./OpsRadarStorage";
import { OpsRadarTaskEditor } from "./OpsRadarTaskEditor";
import { OpsRadarTaskTable } from "./OpsRadarTaskTable";

export function OpsRadarDemoClient() {
  const [scenarioId, setScenarioId] = useState(DEFAULT_OPS_RADAR_SCENARIO_ID);
  const [tasks, setTasks] = useState<DemoTask[]>(() => freshOpsRadarScenario(DEFAULT_OPS_RADAR_SCENARIO_ID));
  const [reviewId, setReviewId] = useState(0);
  const [evaluated, setEvaluated] = useState(false);
  const [baseline, setBaseline] = useState<ReturnType<typeof evaluateOpsRadar>>();
  const [selectedId, setSelectedId] = useState<string>();
  const scenario = opsRadarScenarioById(scenarioId);
  const result = useMemo(() => evaluateOpsRadar({ tasks, today: OPS_RADAR_TODAY }), [tasks]);
  const actionQueue = useMemo(() => buildOpsRadarActionQueue(result), [result]);
  const selectedTask = result.tasks.find((task) => task.id === selectedId);
  const selectedReason = result.bottlenecks.find((reason) => reason.taskId === selectedId);
  const editingTask = tasks.find((task) => task.id === selectedId) ?? tasks[0];
  const runEvaluation = () => { setEvaluated(true); setBaseline((current) => current ?? result); setSelectedId(result.bottlenecks[0]?.taskId ?? actionQueue[0]?.taskId); };
  const complete = (id: string) => {
    if (!evaluated || !actionQueue.find((item) => item.taskId === id)?.canComplete) return;
    const next = tasks.map((task) => task.id === id ? { ...task, state: "completed" as const } : task);
    const nextResult = evaluateOpsRadar({ tasks: next, today: OPS_RADAR_TODAY });
    setTasks(next);
    setBaseline((current) => current ?? result);
    setSelectedId(nextResult.bottlenecks[0]?.taskId ?? id);
  };
  const updateTask = (taskId: string, patch: Partial<DemoTask>) => {
    if (patch.state && tasks.find(t => t.id === taskId)?.state === "approval_pending") return;
    const next = tasks.map(task => task.id === taskId ? { ...task, ...patch } : task);
    if (next.some(t => t.state === "completed" && t.dependencies.some(id => !next.some(prior => prior.id === id && prior.state === "completed")))) {
      window.alert("완료한 업무의 선행 업무가 미완료입니다. 후속 업무를 먼저 재개하세요.");
      return;
    }
    setTasks(next);
  };
  const addTask = () => {
    if (tasks.length >= 16) return;
    const task: DemoTask = { id: `task-${crypto.randomUUID()}`, title: "신규 업무", owner: "미지정", dueDate: OPS_RADAR_TODAY, risk: "medium", state: "open", dependencies: [] };
    setTasks((current) => [...current, task]);
    setSelectedId(task.id);
  };
  const deleteTask = (taskId: string) => {
    if (tasks.length <= 1) return;
    const remaining = removeOpsRadarTask(tasks, taskId);
    setTasks(remaining);
    setSelectedId(remaining[0]?.id);
  };
  const startScenario = (nextScenarioId: string) => {
    if (JSON.stringify(tasks) !== JSON.stringify(freshOpsRadarScenario(scenarioId)) &&
      !confirm("현재 편집 내용을 초기화할까요? 저장한 상황은 유지됩니다.")) return;
    setReviewId(id => id + 1);
    setScenarioId(nextScenarioId);
    setTasks(freshOpsRadarScenario(nextScenarioId));
    setEvaluated(false);
    setBaseline(undefined);
    setSelectedId(undefined);
  };
  const reset = () => startScenario(scenarioId);
  const loadSnapshot = (snapshot: OpsRadarSnapshot) => {
    const loadedTasks = snapshot.tasks.map((task) => ({ ...task, dependencies: [...task.dependencies] }));
    const loadedResult = evaluateOpsRadar({ tasks: loadedTasks, today: OPS_RADAR_TODAY });
    setReviewId(id => id + 1);
    setScenarioId(snapshot.scenarioId);
    setTasks(loadedTasks);
    setEvaluated(true);
    setBaseline(loadedResult);
    setSelectedId(loadedResult.bottlenecks[0]?.taskId ?? loadedTasks[0]?.id);
  };
  const visibleResult = evaluated ? result : undefined;
  const leadAction = actionQueue[0];
  return <div lang="ko" className="min-h-screen overflow-x-hidden bg-slate-100 text-slate-900"><PublicDemoHeader variant="opsRadar" title="작전 과업 병목관리" />
    <main className="mx-auto max-w-7xl space-y-4 px-3 py-5 sm:px-6 sm:py-8">
      <section className="rounded-lg border border-slate-300 bg-white p-4 sm:p-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start"><div><p className="text-sm font-semibold text-blue-800">업무 진행·병목 평가</p><h2 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">작전 과업 병목관리</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">업무 선후행 관계를 기준으로 진행 가능 여부와 병목 원인을 확인하는 공개 시연 화면입니다.</p></div><button type="button" onClick={runEvaluation} className="shrink-0 rounded bg-blue-800 px-4 py-2.5 font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800">시연 시작</button></div>
        <div className="mt-4 grid gap-2 text-xs sm:grid-cols-3"><p className="rounded bg-slate-100 px-3 py-2">비식별 샘플 데이터</p><p className="rounded bg-slate-100 px-3 py-2">브라우저 규칙 기반 평가</p><p className="rounded bg-slate-100 px-3 py-2">운영 시스템 연동 전 시연판</p></div>
        <ol aria-label="4단계 시연 순서" className="mt-4 grid gap-2 text-sm sm:grid-cols-4"><li className="rounded border border-slate-200 p-2">① 상황 선택</li><li className="rounded border border-slate-200 p-2">② 평가 실행</li><li className="rounded border border-slate-200 p-2">③ 병목 해소</li><li className="rounded border border-slate-200 p-2">④ 보고문 생성</li></ol>
        <details className="mt-4 rounded border border-slate-200 p-3 text-sm"><summary className="cursor-pointer font-medium">1분 시연 방법</summary><p className="mt-2 text-slate-600">상황을 고른 뒤 업무 평가를 실행하고, 병목으로 표시된 업무를 선택해 영향 업무를 확인합니다. 업무를 수정하고 대안 비교에서 변경 내역과 지표를 대조합니다. 채택 사유와 안을 선택한 뒤 보고 요약에서 수치의 근거를 확인합니다.</p></details>
      </section>
      <section aria-labelledby="ops-scenario-title" data-tour-id="ops-radar-tasks" className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h2 id="ops-scenario-title" className="font-semibold text-slate-900">상황 선택</h2>
            <p className="mt-1 text-sm text-slate-600" data-testid="ops-scenario-summary">{scenario.summary}</p>
          </div>
          <div className="w-full sm:w-72">
            <label className="block text-xs font-medium text-slate-700" htmlFor="ops-scenario">시연 상황</label>
            <select id="ops-scenario" data-testid="ops-scenario-select" value={scenarioId} onChange={(event) => startScenario(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
              {OPS_RADAR_SCENARIOS.map((item) => <option key={item.id} value={item.id}>{item.title} ({item.tasks.length}개 업무)</option>)}
            </select>
          </div>
        </div>
      </section>
      <OpsRadarStorage scenarioId={scenarioId} scenarioTitle={scenario.title} tasks={tasks} result={result} onLoad={loadSnapshot} />
      <section className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-3"><span className={`rounded px-3 py-1.5 text-sm font-medium ${evaluated ? "bg-blue-100 text-blue-900" : "bg-slate-200 text-slate-700"}`}>{evaluated ? "평가 완료 · 규칙 기반 평가" : "평가 전"}</span><span className="text-xs text-slate-600">브라우저 내 시연 상태 · 새로고침하면 초기화</span></div><div className="flex gap-2"><button type="button" data-tour-id="ops-radar-evaluate" data-tour-action="evaluate" aria-pressed={evaluated} onClick={runEvaluation} className="rounded bg-blue-800 px-3 py-2 text-sm font-semibold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800">업무 평가 실행</button><button type="button" onClick={reset} className="rounded border border-slate-400 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">시연 초기화</button></div></section>
      <OpsRadarMetrics result={visibleResult} baseline={baseline} />
      {visibleResult && baseline && <OpsRadarReview key={`review-${reviewId}`} a={baseline} b={visibleResult} title={scenario.title}
        apply={(base, current) => {
          setBaseline(base);
          setTasks(editableTasks(current));
          setSelectedId(current.bottlenecks[0]?.taskId ?? current.tasks[0]?.id);
        }} />}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]"><OpsRadarGraph result={result} evaluated={evaluated} onSelect={setSelectedId} /><OpsRadarDetailPanel evaluated={evaluated} task={selectedTask} reason={selectedReason} /></div>
      {editingTask ? <OpsRadarTaskEditor tasks={tasks} task={editingTask} onSelect={setSelectedId} onChange={updateTask} onAdd={addTask} onDelete={deleteTask} /> : null}
      <section data-testid="ops-action-queue" aria-labelledby="ops-action-queue-title" className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 id="ops-action-queue-title" className="font-semibold">현재 병목 조치</h2>
        <p className="mt-1 text-sm text-slate-600" data-testid="ops-action-lead">{!evaluated ? "업무 평가를 실행하면 현재 병목 순서로 조치 항목을 표시합니다." : leadAction ? `우선 조치: ${leadAction.title} · ${leadAction.reason}` : "즉시 조치가 필요한 업무가 없습니다."}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {actionQueue.map((item) => <li key={item.taskId} className="rounded border border-slate-200 p-3">
            <p className="text-sm font-medium text-slate-900">{item.title}{evaluated && item.isBottleneck ? <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 text-[11px] font-bold text-white">병목</span> : null}</p>
            <p className="mt-1 text-xs text-slate-600">{item.owner} · {evaluated ? item.reason : "평가 전"}{evaluated && item.impactCount > 0 ? ` · 후속 ${item.impactCount}건` : ""}</p>
            <button type="button" data-testid={`ops-action-${item.taskId}`} disabled={!evaluated || !item.canComplete} onClick={() => complete(item.taskId)} className="mt-2 rounded border border-blue-700 px-3 py-2 text-sm text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500">{item.title} {tasks.find(t=>t.id===item.taskId)?.state==="approval_pending"?"모의 승인 처리":"완료 처리"}</button>
          </li>)}
        </ul>
      </section>
      {evaluated && <div className="flex flex-wrap justify-end gap-4 text-sm font-medium text-blue-800">
        <a className="underline underline-offset-4" href="#ops-review">대안 비교 및 채택으로 이동 ↑</a>
        <a className="underline underline-offset-4" href="#ops-sources">보고 수치 근거 확인 ↓</a>
      </div>}
      <OpsRadarTaskTable tasks={result.tasks} evaluated={evaluated} onSelect={setSelectedId} />
      {evaluated ? <OpsRadarReport key={`report-${reviewId}`} onSelect={setSelectedId} result={result} tasks={tasks} scenarioTitle={scenario.title} /> : null}
    </main></div>;
}
