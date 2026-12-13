"use client";

import { useState } from "react";
import { readTab, writeTab } from "@/lib/demo/tab-storage";
import { parseOpsRadarSnapshot, type OpsRadarSnapshot } from "@/lib/demo/ops-radar-snapshot";
import type { DemoTask, EvaluationResult } from "@/lib/demo/ops-radar-types";

interface SavedScenario {
  id: string;
  createdAt: string;
  snapshot: OpsRadarSnapshot;
}

export function OpsRadarStorage({
  scenarioId,
  scenarioTitle,
  tasks,
  onLoad,
}: {
  scenarioId: string;
  scenarioTitle: string;
  tasks: DemoTask[];
  result: EvaluationResult;
  onLoad: (snapshot: OpsRadarSnapshot) => void;
}) {
  const [saved, setSaved] = useState<SavedScenario[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const busy = false;
  const [message, setMessage] = useState("");

  const refresh = () => {
    const items = readTab<SavedScenario[]>("scenarios", []);
    setSaved(items);
    setSelectedId(items[0]?.id ?? "");
    setMessage(items.length + "개 저장본을 불러왔습니다.");
  };

  const save = () => {
    try {
      const snapshot = parseOpsRadarSnapshot(JSON.stringify({ scenarioId, scenarioTitle, tasks }));
      const item = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), snapshot };
      const items = [item, ...readTab<SavedScenario[]>("scenarios", [])];
      if (!writeTab("scenarios", items)) throw new Error("storage");
      refresh();
      setMessage("현재 탭에 저장했습니다.");
    } catch {
      setMessage("입력값과 저장 공간을 확인하세요. 저장하지 못했습니다.");
    }
  };

  const manage = (rename: boolean) => {
    const current = saved.find(s=>s.id===selectedId);
    if(!current) return;
    const name=rename?prompt("저장본 이름",current.snapshot.scenarioTitle)?.trim().slice(0,60):"";
    if(rename?!name:!confirm("이 저장본을 삭제할까요?"))return;
    const items=saved.flatMap(s=>s!==current?[s]:name?[{...s,snapshot:{...s.snapshot,scenarioTitle:name}}]:[]);
    if(!writeTab("scenarios",items))return setMessage("저장 공간을 확인하세요.");
    refresh();
  };

  const load = () => {
    const item = saved.find((savedItem) => savedItem.id === selectedId);
    if (!item) return;
    if (window.confirm("편집 내용을 저장본으로 교체할까요?")) onLoad(parseOpsRadarSnapshot(JSON.stringify(item.snapshot)));
    else return;
    setMessage("저장된 상황을 적용했습니다.");
  };

  return <section aria-labelledby="ops-storage-title" className="rounded-lg border border-slate-200 bg-white p-4">
    <h2 id="ops-storage-title" className="font-semibold text-slate-900">상황 저장·불러오기</h2>
    <p className="mt-1 text-sm text-slate-600">이 탭에서만 유지되며 탭을 닫으면 사라집니다. 실제 부대명·인명·좌표 등 민감정보는 저장하지 마세요.</p>
    <div className="mt-3 flex flex-wrap flex-col gap-2 sm:flex-row sm:items-end">
      <button type="button" data-testid="ops-save-scenario" disabled={busy} onClick={save} className="rounded bg-blue-800 px-3 py-2 text-sm font-semibold text-white disabled:bg-slate-400">현재 상황 탭에 저장</button>
      <button type="button" data-testid="ops-refresh-scenarios" disabled={busy} onClick={refresh} className="rounded border border-slate-400 px-3 py-2 text-sm disabled:text-slate-400">저장본 조회</button>
      <div className="min-w-0 flex-1">
        <label htmlFor="ops-saved-scenario" className="block text-xs font-medium text-slate-700">저장된 상황</label>
        <select id="ops-saved-scenario" data-testid="ops-saved-scenario" value={selectedId} onChange={(event) => setSelectedId(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm" disabled={!saved.length}>
          {!saved.length ? <option value="">저장본 조회 필요</option> : saved.map((item) => <option key={item.id} value={item.id}>{item.snapshot.scenarioTitle} · {new Date(item.createdAt).toLocaleString("ko-KR")}</option>)}
        </select>
      </div>
      <button type="button" disabled={!selectedId} onClick={()=>manage(true)} className="p-2 text-sm disabled:opacity-50">이름 변경</button>
      <button type="button" disabled={!selectedId} onClick={()=>manage(false)} className="p-2 text-sm disabled:opacity-50">삭제</button>
      <button type="button" data-testid="ops-load-scenario" disabled={busy || !selectedId} onClick={load} className="rounded border border-blue-700 px-3 py-2 text-sm font-semibold text-blue-900 disabled:border-slate-300 disabled:text-slate-400">선택 저장본 적용</button>
    </div>
    <p aria-live="polite" data-testid="ops-storage-status" className="mt-2 text-xs text-slate-600">{busy ? "처리 중..." : message}</p>
  </section>;
}
