"use client";

import { useState } from "react";
import { OPS_RADAR_TODAY } from "@/lib/demo/ops-radar-scenario";
import { reviewChanges } from "@/lib/demo/ops-radar-review";
import type { EvaluationResult } from "@/lib/demo/ops-radar-types";

type Review = {
  a: EvaluationResult;
  b: EvaluationResult;
  choice: "A" | "B";
  reason: string;
  time: string;
};
const secondary = "rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50";
const metrics = [
  ["highRisk", "고위험"], ["delayed", "지연"], ["reportReady", "보고 가능"],
] as const;

function download(records: Review[], title: string) {
  const text = records.map(({ time, a, b, choice, reason }) => [
    `[시연 검토자] ${time} · ${choice}안 채택 · ${reason}`,
    ...metrics.map(([key, label]) => `${label} A ${a.metrics[key]}건 → B ${b.metrics[key]}건`),
    ...reviewChanges(a, b).map(c => `${c.title} | ${c.fields.join(" / ")}`),
  ].join("\n")).join("\n\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", title, " · 모의 기준일 ", OPS_RADAR_TODAY, "\n\n", text], { type: "text/plain;charset=utf-8" }));
  link.download = "ops-review.txt";
  link.click();
  URL.revokeObjectURL(link.href);
}

export function OpsRadarReview({ a, b, title, apply }: {
  a: EvaluationResult; b: EvaluationResult; title: string;
  apply: (base: EvaluationResult, current: EvaluationResult) => void;
}) {
  const [records, setRecords] = useState<Review[]>([]);
  const [reason, setReason] = useState("");
  const changes = reviewChanges(a, b);
  const adopt = (choice: Review["choice"]) => {
    const time = new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul", hour12: false }) + " KST";
    setRecords(prev => [{ a, b, choice, reason, time }, ...prev].slice(0, 5));
    setReason("");
    const chosen = choice === "A" ? a : b;
    apply(chosen, chosen);
  };

  return <section id="ops-review" aria-labelledby="review-title" className="scroll-mt-4 rounded-lg border border-slate-300 bg-white p-4 text-sm">
    <div className="flex flex-wrap items-baseline justify-between gap-1">
      <h2 id="review-title" className="text-base font-semibold">대안 비교 및 채택</h2>
      <span className="text-xs text-slate-600">모의 기준일 {OPS_RADAR_TODAY} · {title}</span>
    </div>
    <p className="mt-1 leading-6 text-slate-600">A안은 비교 기준입니다. 아래에서 업무를 수정하면 B안에 반영됩니다.</p>
    <div className="mt-3 grid gap-4 lg:grid-cols-[2fr_3fr]">
      <table className="w-full self-start text-center tabular-nums">
        <thead className="bg-slate-100 text-xs text-slate-600"><tr>{["지표", "기준 A", "수정 B", "증감"].map(h => <th key={h} className="py-2">{h}</th>)}</tr></thead>
        <tbody>{metrics.map(([key, label]) => {
          const delta = b.metrics[key] - a.metrics[key];
          return <tr key={key} className="border-b border-slate-100">
            <th className="py-2 font-medium">{label}</th><td>{a.metrics[key]}</td><td>{b.metrics[key]}</td>
            <td className={delta ? "font-semibold text-blue-800" : "text-slate-500"}>{delta > 0 ? "+" : ""}{delta}</td>
          </tr>;
        })}</tbody>
      </table>
      <div className="min-w-0 rounded bg-slate-50 p-3">
        <h3 className="font-semibold">입력 및 평가 변화 <span className="ml-1 text-blue-800">{changes.length}건</span></h3>
        {changes.length ? <ul className="mt-1 max-h-56 divide-y divide-slate-200 overflow-auto">
          {changes.map(c => <li key={c.id} className="break-all py-2"><strong className="mr-3 font-medium">{c.title}</strong>{" "}
            <span className="text-slate-600">{c.fields.join(" · ")}</span></li>)}
        </ul> : <p className="mt-2 text-slate-600">두 안이 같습니다. <a className="text-blue-800 underline" href="#ops-task-editor-title">선택 업무 수정</a>에서 담당이나 기한을 바꿔 보세요.</p>}
      </div>
    </div>
    {changes.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2">
      <label htmlFor="ops-reason" className="font-medium">채택 사유</label>
      <select id="ops-reason" className={secondary} value={reason} onChange={e => setReason(e.target.value)}>
        <option value="">사유 선택</option>
        {["일정 유지", "기한 조정", "담당 조정", "진행 상태 반영", "선행 관계 수정", "추가 검토 필요"].map(r => <option key={r}>{r}</option>)}
      </select>
      <div className="flex gap-2">
        <button disabled={!reason} className={secondary + " disabled:opacity-50"} onClick={() => adopt("A")}>A안 채택</button>
        <button disabled={!reason} className="rounded bg-blue-800 px-3 py-2 font-semibold text-white disabled:opacity-50" onClick={() => adopt("B")}>B안 채택</button>
      </div>
      <span className="text-xs text-slate-600">채택한 안이 새 기준이 됩니다.</span>
    </div>}
    <div className="mt-4 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">채택 기록 <span className="font-normal text-slate-500">· 최근 5건</span></h3>
        {records.length > 0 && <button className={secondary} onClick={() => download(records, title)}>기록 내려받기</button>}
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-600">이 화면에서만 유지됩니다. 새로고침, 초기화, 상황 변경 또는 저장본 적용 시 기록이 지워집니다.</p>
      <ul aria-live="polite">{records.map((r, i) => <li className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded bg-blue-50 px-3 py-2" key={i}>
        <div><strong className="text-blue-900">{r.choice}안 채택</strong> · {r.reason} <span className="ml-1 whitespace-nowrap text-xs text-slate-600">{r.time}</span></div>
        <button className={secondary} onClick={() => { setReason(""); apply(r.a, r.b); }}>비교 복원</button>
      </li>)}</ul>
      {records.length > 0 && <p className="mt-2 text-xs text-slate-600">비교 복원 시 현재 편집 내용을 해당 시점의 두 안으로 교체합니다.</p>}
    </div>
  </section>;
}
