"use client";
import { useState } from "react";

type Summary = {
  title: string;
  status: string;
  due: string | null;
  hash: string;
};
type Mode = "draft" | "restore" | "approve";
type Review = {
  id: string;
  at: string;
  author: string;
  version: number;
  reason: string;
  mode: Mode;
  selected: Summary;
  before: Summary | null;
};
type Data = {
  items: { id: string; title: string }[];
  current?: Summary;
  nodeId?: string;
  history: Review[];
  edit: boolean;
  admin: boolean;
};
const labels = {
  draft: "현재 업무로 초안 작성",
  restore: "이전 요약 복원",
  approve: "승인",
};
const describe = (s: Summary) =>
  [
    s.title,
    s.status,
    s.due ? new Date(s.due).toLocaleDateString("ko-KR") : "기한 없음",
  ].join(" · ");
export function ProjectReview({
  projectId,
  preferred,
}: {
  projectId: string;
  preferred: string | null;
}) {
  const [data, set] = useState<Data>();
  const [reason, change] = useState("");
  const [busy, working] = useState(false);
  const [message, notify] = useState("");
  const url = "/api/projects/" + encodeURIComponent(projectId) + "/reviews";
  const latest = data?.history[0];
  const current = data?.current;
  const matches = latest && current && latest.selected.hash === current.hash;
  const style =
    "rounded-md border px-3 py-2 text-sm disabled:opacity-50 hover:bg-muted";
  async function load(id?: string, mode?: Mode, target?: string) {
    if (busy) return;
    working(true);
    notify("");
    try {
      if (mode) {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nodeId: id,
            base: latest?.id ?? null,
            hash: current?.hash,
            reason,
            mode,
            target,
          }),
        });
        if (!res.ok) throw new Error((await res.json()).error);
        change("");
      }
      const r = await fetch(
        url + (id ? "?nodeId=" + encodeURIComponent(id) : ""),
        { cache: "no-store" },
      );
      if (!r.ok) throw new Error((await r.json()).error);
      set(await r.json());
      change("");
    } catch (e) {
      set(undefined);
      notify(e instanceof Error ? e.message : "조회 실패");
    } finally {
      working(false);
    }
  }
  return (
    <section className="rounded-xl border bg-card p-4 text-sm space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">프로젝트 업무 검토</h2>
        <button
          disabled={busy}
          className={style}
          onClick={() => load(data?.nodeId ?? preferred ?? undefined)}
        >
          {busy ? "조회 중…" : "업무 불러오기"}
        </button>
        {current && (
          <select
            className={style + " max-w-full bg-background"}
            disabled={busy}
            aria-label="검토 업무"
            value={data.nodeId}
            onChange={(e) => load(e.target.value)}
          >
            {data.items.map((i) => (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ))}
          </select>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
      {data && !current && <p>검토할 업무가 없습니다.</p>}
      {data && current && (
        <>
          <p>현재 업무　{describe(current)}</p>
          {latest && (
            <p>
              최근 기록 v{latest.version}　{describe(latest.selected)} ·{" "}
              {matches
                ? latest.mode === "approve"
                  ? "승인됨"
                  : "검토 중"
                : "원문 또는 업무 변경 · 새 초안 필요"}
            </p>
          )}
          <p className="text-muted-foreground">
            검토 이력은 제목·수동 상태·기한과 본문의 해시를 보관합니다. 복원하면
            요약의 새 초안이 생성되고 업무 원본은 유지됩니다. 현재 업무와
            일치하는 승인본만 내보낼 수 있습니다.
          </p>
          {data.edit && (
            <div className="flex flex-wrap gap-2">
              <input
                aria-label="검토 사유"
                value={reason}
                placeholder="검토·복원 사유"
                maxLength={180}
                className={style + " min-w-0 flex-1"}
                onChange={(e) => change(e.target.value)}
              />
              <button
                className={style}
                disabled={busy || !reason.trim()}
                onClick={() => load(data.nodeId, "draft")}
              >
                {labels.draft}
              </button>
              {data.admin && (
                <button
                  className={style}
                  disabled={
                    busy ||
                    !matches ||
                    !reason.trim() ||
                    latest?.mode === "approve"
                  }
                  onClick={() => load(data.nodeId, "approve")}
                >
                  관리자 승인
                </button>
              )}
            </div>
          )}
          {matches && latest.mode === "approve" && (
            <a
              className="block underline"
              href={
                url +
                "?nodeId=" +
                encodeURIComponent(data.nodeId!) +
                "&export=" +
                encodeURIComponent(latest.id)
              }
            >
              승인된 요약 내려받기
            </a>
          )}
          <details>
            <summary className="cursor-pointer">
              최근 검토 이력 (최대 30건)
            </summary>
            {data.history.map((r) => (
              <div className="py-2 border-b" key={r.id}>
                <p>
                  v{r.version} · {labels[r.mode]} · {r.author} ·{" "}
                  {new Date(r.at).toLocaleString("ko-KR")}　{r.reason}
                </p>
                <p>
                  {r.before ? describe(r.before) + " → " : ""}
                  {describe(r.selected)}
                </p>
                {data.edit && (
                  <button
                    className={style}
                    disabled={busy || !reason.trim()}
                    onClick={() => load(data.nodeId, "restore", r.id)}
                  >
                    이 요약을 새 초안으로 복원
                  </button>
                )}
              </div>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
