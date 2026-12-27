"use client";

import { useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Download,
  Sparkles,
  Plus,
  RotateCcw,
} from "lucide-react";
import {
  checkedProposal,
  adopt,
  applyTasks,
  canClose,
  evaluate,
  formats,
  fromLines,
  hasTypedCounts,
  register,
  reportData,
  taskList,
  TODAY,
  weekEnd,
  type Item,
  type Candidate,
} from "@/lib/demo/meeting-flow";
import { dependencyOptions } from "@/lib/demo/ops-radar-actions";
import { reviewChanges } from "@/lib/demo/ops-radar-review";
import type { Props } from "./FlowShell";

function download(blob: Blob, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function warn(e: unknown) {
  return e instanceof Error ? e.message : "처리할 수 없습니다.";
}
function Source({ task }: { task: Item }) {
  return (
    <details>
      <summary>원문 보기 · {task.id}</summary>
      <p className="whitespace-pre-wrap">{task.source}</p>
    </details>
  );
}
function Candidates({ c, save, notify }: Props) {
  const remaining = c.candidates.filter(
    (i) => !c.tasks.some((t) => t.candidateId === i.candidateId),
  );
  const edit = (item: Candidate, patch: Partial<Candidate>) =>
    save({
      ...c,
      candidates: c.candidates.map((i) =>
        i === item ? { ...i, ...patch } : i,
      ),
    });
  const add = () => {
    const item = {
      candidateId: crypto.randomUUID(),
      source: c.memo.trim() || "직접 추가",
      title: "",
      owner: "",
      dueDate: "",
      selected: true,
    };
    save({
      ...c,
      method: c.method === "메모 수정 중" ? "직접 입력" : c.method,
      candidates: [...c.candidates, item],
    });
  };
  return (
    <section id="candidates" className="panel">
      <div className="line spread">
        <h2>
          조치 후보 <em>{remaining.length}</em>
        </h2>
        <div className="line">
          <button
            disabled={
              remaining.length >= 16 ||
              (c.method === "메모 수정 중" && !!remaining.length)
            }
            onClick={add}
          >
            <Plus size={14} />
            직접 추가
          </button>{" "}
          <button
            data-guide="register"
            className="primary"
            disabled={
              c.method === "메모 수정 중" ||
              !!c.draft ||
              !!c.editing ||
              !remaining.some((i) => i.selected)
            }
            onClick={() => {
              try {
                save(
                  { ...register(c), filter: "전체", person: "전체" },
                  "선택한 조치를 등록했습니다. 사후조치에서 상태를 변경할 수 있습니다.",
                );
              } catch (e) {
                notify(warn(e));
              }
            }}
          >
            <Check size={15} />
            선택 항목 등록 ({remaining.filter((i) => i.selected).length})
          </button>
        </div>
      </div>
      {c.method === "메모 수정 중" && (
        <p role="alert">
          이전 원문으로 만든 목록입니다. 문서지원에서 후보를 다시 만드세요.
        </p>
      )}
      {c.draft && (
        <small>과업상황에서 비교를 마친 후 등록할 수 있습니다.</small>
      )}
      {!remaining.length && (
        <p>검토할 후보가 없습니다. 메모에서 불러오거나 직접 추가하세요.</p>
      )}
      {remaining.map((item, i) => (
        <div
          key={item.candidateId}
          className="entry"
          data-guide={
            item.selected &&
            (!item.title.trim() || !item.owner.trim() || !item.dueDate)
              ? "candidate-fix"
              : undefined
          }
        >
          <div
            className="line"
            data-guide-with={item.selected ? "register" : undefined}
          >
            <input
              data-guide="pick"
              aria-label={"후보 " + (i + 1) + " 선택"}
              type="checkbox"
              checked={item.selected}
              onChange={(e) => edit(item, { selected: e.target.checked })}
            />
            <input
              aria-label={"후보 " + (i + 1) + " 업무명"}
              maxLength={90}
              placeholder="업무명"
              className="grow"
              value={item.title}
              onChange={(e) => edit(item, { title: e.target.value })}
            />
            <button
              onClick={() =>
                save({
                  ...c,
                  candidates: c.candidates.filter((t) => t !== item),
                })
              }
            >
              제외
            </button>
          </div>
          <div className="line sub">
            <input
              aria-label={"후보 " + (i + 1) + " 담당"}
              maxLength={60}
              placeholder="담당 확인"
              value={item.owner}
              onChange={(e) => edit(item, { owner: e.target.value })}
            />
            <input
              aria-label={"후보 " + (i + 1) + " 기한"}
              type="date"
              value={item.dueDate}
              onChange={(e) => edit(item, { dueDate: e.target.value })}
            />
          </div>
          <details className="sub">
            <summary>
              근거 확인
              {!item.source.includes(item.owner) ||
              !item.source.includes(item.dueDate) ||
              !item.owner ||
              !item.dueDate
                ? " · 담당 또는 기한 확인 필요"
                : ""}
            </summary>
            <p className="whitespace-pre-wrap">{item.source}</p>
          </details>
        </div>
      ))}
      <div className="line spread end">
        <small>선택한 업무의 담당과 기한을 확인하세요.</small>
      </div>
    </section>
  );
}

export function Memo(props: Props) {
  const { c, save, notify } = props;
  const [busy, setBusy] = useState(false);
  const [suggestion, suggest] = useState<{
    memo: string;
    rows: Candidate[];
    label: string;
  }>();
  const replace = (rows: Candidate[], method: string) => {
    if (rows.length > 16)
      return notify("한 번에 최대 16줄까지 정리할 수 있습니다.");
    if (
      c.candidates.some(
        (i) => !c.tasks.some((t) => t.candidateId === i.candidateId),
      ) &&
      !confirm("남은 후보를 새 목록으로 교체할까요? 등록된 업무는 유지됩니다.")
    )
      return;
    request.current++;
    setBusy(false);
    save({
      ...c,
      candidates: rows.filter(
        (r) =>
          !c.tasks.some((t) => t.source === r.source && t.title === r.title),
      ),
      method,
    });
    suggest(undefined);
  };
  const request = useRef(0);
  async function generate() {
    const version = ++request.current;
    setBusy(true);
    suggest(undefined);
    try {
      const res = await fetch("/api/demo/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: "afterAction",
          mode: "meetingCandidates",
          sourceText: c.memo,
        }),
        signal: AbortSignal.timeout(65000),
      });
      const data = await res.json();
      if (version !== request.current) return;
      if (!res.ok || !data.result?.workItems?.length)
        throw new Error(
          data.error ||
            "근거를 확인할 후보가 없습니다. 직접 입력할 수 있습니다.",
        );
      const rows = data.result.workItems
        .slice(0, 16)
        .map((t: { title: string; owner: string; dueDate: string }) =>
          checkedProposal(c.memo, t),
        );
      suggest({
        memo: c.memo,
        rows,
        label: /^gemini/i.test(data.result.model) ? "Gemini 제안" : "대체 예시",
      });
    } catch {
      if (request.current === version) {
        const lines = fromLines(c.memo);
        if (lines.length > 0 && lines.length <= 16) {
          suggest({
            memo: c.memo,
            rows: lines.map((r) => ({ ...r, selected: false })),
            label: "줄별 정리 · AI 미사용",
          });
        }
        notify(
          "AI 추출 실패 · 기존 후보는 유지됩니다. 줄별 정리 결과를 확인하거나 직접 입력하세요.",
        );
      }
    } finally {
      if (request.current === version) setBusy(false);
    }
  }
  return (
    <div className="split">
      <section className="panel">
        <div className="line spread">
          <h2>회의 메모</h2>
          <em>{c.method}</em>
        </div>
        <p>
          합성 자료만 입력하세요. 한 줄에 업무명 | 담당 | 기한 순으로
          작성합니다.
        </p>
        <textarea
          data-guide="memo"
          aria-label="회의 메모"
          maxLength={4000}
          rows={8}
          value={c.memo}
          onChange={(e) => {
            request.current++;
            setBusy(false);
            suggest(undefined);
            save({
              ...c,
              memo: e.target.value,
              method: "메모 수정 중",
              changed: true,
            });
          }}
        />
        <div className="line">
          <button
            data-guide="make-candidates"
            disabled={!c.memo.trim()}
            onClick={() => replace(fromLines(c.memo), "줄별 정리")}
          >
            줄별 후보 만들기
          </button>
          <button disabled={busy || !c.memo.trim()} onClick={generate}>
            <Sparkles size={15} />
            {busy ? "분석 중…" : "AI로 후보 추출"}
          </button>
        </div>
        {busy && (
          <p role="status">
            AI 응답 대기 중입니다. 기다리는 동안 줄별로 정리하거나 직접 수정할
            수 있습니다.
          </p>
        )}
        <small>
          AI 추출 시 입력한 합성 메모를 Gemini에 전송합니다. 원문에 없는 담당과
          기한은 비워 둡니다.
        </small>
        {suggestion?.memo === c.memo && (
          <div className="entry">
            <h3>{suggestion.label} · 검토 후 선택</h3>
            <small>
              담당과 기한이 원문과 일치하는지 확인하세요. 제안은 자동 등록되지
              않습니다.
            </small>
            {suggestion.rows.map((t) => (
              <p key={t.candidateId}>
                {t.title} · {t.owner || "담당 미확인"} ·{" "}
                {t.dueDate || "기한 미확인"}
              </p>
            ))}
            <button onClick={() => replace(suggestion.rows, suggestion.label)}>
              검토 목록에 반영
            </button>
          </div>
        )}
        {c.method === "메모 수정 중" && (
          <p role="status">
            기존 후보는 이전 원문을 유지합니다. 수정한 메모로 후보를 다시
            만드세요.
          </p>
        )}
        {c.tasks.length > 0 && (
          <div className="entry">
            <h3>등록한 업무</h3>
            {c.tasks.map((t) => (
              <Source key={t.id} task={t} />
            ))}
            <button onClick={() => props.go(1)}>
              진행 상태 관리
              <ArrowRight size={15} />
            </button>
          </div>
        )}
      </section>
      <Candidates {...props} />
    </div>
  );
}

const states = {
  completed: "완료",
  delayed: "기한 경과",
  approval_wait: "승인 대기",
  blocked: "선행 대기",
  ready: "진행 가능",
  error: "관계 오류",
};

function Edit({
  t,
  items,
  onChange,
  pending,
}: {
  pending: boolean;
  t: Item;
  items: Item[];
  onChange: (patch: Partial<Item>) => void;
}) {
  return (
    <div className="fields">
      <label>
        업무명
        <input
          maxLength={90}
          value={t.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </label>
      <div className="pair">
        <label>
          담당
          <input
            maxLength={60}
            value={t.owner}
            onChange={(e) => onChange({ owner: e.target.value })}
          />
        </label>
        <label data-guide="due">
          기한
          <input
            type="date"
            value={t.dueDate}
            onChange={(e) => onChange({ dueDate: e.target.value })}
          />
        </label>
      </div>
      <div className="pair">
        <label>
          위험도
          <select
            value={t.risk}
            onChange={(e) => onChange({ risk: e.target.value as Item["risk"] })}
          >
            <option value="low">낮음</option>
            <option value="medium">보통</option>
            <option value="high">높음</option>
          </select>
        </label>
        <label>
          검토 절차
          <select
            disabled={t.state === "completed" || pending}
            value={t.state === "approval_pending" ? "approval_pending" : "open"}
            onChange={(e) =>
              onChange({ state: e.target.value as Item["state"] })
            }
          >
            <option value="open">일반</option>
            <option value="approval_pending">모의 승인 필요</option>
          </select>
        </label>
      </div>
      {items.length > 1 && (
        <fieldset>
          <legend>선행 업무</legend>
          {dependencyOptions(items, t.id).map((a) => (
            <label className="line" key={a.id}>
              <input
                type="checkbox"
                checked={t.dependencies.includes(a.id)}
                onChange={(e) =>
                  onChange({
                    dependencies: e.target.checked
                      ? [...t.dependencies, a.id]
                      : t.dependencies.filter((x) => x !== a.id),
                  })
                }
              />
              {a.title}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}
function TaskCard({ t, c, save, notify }: Props & { t: Item }) {
  const edit = c.editing?.id === t.id ? c.editing : undefined;
  const set = (editing: Item | undefined) => save({ ...c, editing });
  const current = evaluate(c.tasks).tasks.find((a) => a.id === t.id)!;
  const done = t.state === "completed";
  const blocked = !canClose(c.tasks, t);
  const update = (next: Item, action: string) => {
    try {
      save(
        applyTasks(
          { ...c, editing: undefined },
          c.tasks.map((x) => (x.id === t.id ? next : x)),
          t.id + " " + t.title + " · " + action,
        ),
        action + " 반영 완료",
      );
    } catch (e) {
      notify(warn(e));
    }
  };
  return (
    <article className="entry">
      <div className="line spread">
        <h3>
          <small>{t.id}</small> {t.title}
        </h3>
        <em className={current.status === "delayed" ? "late" : ""}>
          {states[current.status]}
        </em>
      </div>
      <p>
        {t.owner}　·　기한 {t.dueDate}
        {done ? "　·　완료 " + t.completedOn : ""}
      </p>
      <Source task={t} />
      {edit ? (
        <>
          <Edit
            pending={t.state === "approval_pending"}
            t={edit}
            items={c.tasks}
            onChange={(patch) => set({ ...edit, ...patch })}
          />
          <div className="line">
            <button onClick={() => set(undefined)}>취소</button>
            <button
              data-guide="edit-save"
              className="primary"
              onClick={() => update(edit, "업무 수정")}
            >
              수정 저장
            </button>
          </div>
        </>
      ) : (
        <div className="line">
          <button disabled={!!c.draft || !!c.editing} onClick={() => set(t)}>
            수정
          </button>
          <button
            data-guide={t.state === "open" && !blocked ? "complete" : undefined}
            disabled={(blocked && !done) || !!c.draft || !!c.editing}
            onClick={() => {
              if (!done && t.state === "approval_pending") {
                if (
                  confirm("모의 승인을 기록하고 진행 가능 상태로 전환할까요?")
                )
                  update({ ...t, state: "open" }, "모의 승인");
              } else
                update(
                  {
                    ...t,
                    state: done ? "open" : "completed",
                    completedOn: done ? undefined : TODAY,
                  },
                  done ? "재개" : "완료",
                );
            }}
          >
            {done
              ? "재개"
              : blocked
                ? "선행 업무 대기"
                : t.state === "approval_pending"
                  ? "모의 승인"
                  : "완료 처리"}
          </button>
        </div>
      )}
    </article>
  );
}
export function Actions(props: Props) {
  const { c, save, go } = props;
  const list = c.tasks.filter(
    (t) =>
      t.id === c.editing?.id ||
      ((c.person === "전체" || t.owner === c.person) &&
        (c.filter === "전체" ||
          (c.filter === "기한 경과"
            ? t.dueDate < TODAY && t.state !== "completed"
            : c.filter === "완료"
              ? t.state === "completed"
              : t.state !== "completed"))),
  );
  return (
    <div className="split wide">
      <section className="panel" id="register">
        <div className="line spread">
          <h2>
            조치 목록 <em>{list.length}</em>
          </h2>
          <div className="line">
            <select
              aria-label="담당 필터"
              value={c.person}
              onChange={(e) => save({ ...c, person: e.target.value })}
            >
              <option value="전체">담당 전체</option>
              {Array.from(new Set(c.tasks.map((t) => t.owner))).map((owner) => (
                <option key={owner}>{owner}</option>
              ))}
            </select>
            <select
              aria-label="상태 필터"
              value={c.filter}
              onChange={(e) => save({ ...c, filter: e.target.value })}
            >
              {["전체", "기한 경과", "미완료", "완료"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>
        {c.draft && (
          <p>
            검토 중인 수정안이 있습니다. 과업상황에서 채택하거나 취소하세요.
          </p>
        )}
        {list.map((t) => (
          <TaskCard key={t.id + "-" + c.version} {...props} t={t} />
        ))}
        {!list.length && (
          <div className="empty">
            <h3>
              {c.tasks.length
                ? "조건에 맞는 업무가 없습니다."
                : "조치 후보를 먼저 등록하세요."}
            </h3>
            {c.tasks.length ? (
              <button
                data-guide="filter-reset"
                onClick={() => save({ ...c, filter: "전체", person: "전체" })}
              >
                필터 초기화
              </button>
            ) : (
              <button onClick={() => go(0)}>회의 메모 열기</button>
            )}
          </div>
        )}
      </section>
      <Candidates {...props} />
    </div>
  );
}

export function Compare({ c, save, notify, go }: Props) {
  const reason = c.reason || "";
  if (c.editing)
    return (
      <section className="panel empty">
        <h2>편집 중인 업무가 있습니다.</h2>
        <button onClick={() => go(1)}>사후조치로 돌아가기</button>
      </section>
    );
  if (!c.tasks.length)
    return (
      <section className="panel empty">
        <h2>비교할 업무가 없습니다.</h2>
        <p>사후조치에서 업무를 등록하거나 기존 시연 상황을 불러오세요.</p>
        <button className="primary" onClick={() => go(1)}>
          사후조치 열기
        </button>{" "}
        <a className="button" href="?tools=1">
          기존 상황 4종 열기
        </a>
      </section>
    );
  const draft = c.draft ?? { base: c.version, a: c.tasks, b: c.tasks };
  const a = evaluate(draft.a),
    b = evaluate(draft.b);
  const t = draft.b.find((x) => x.id === c.selectedId) ?? draft.b[0];
  const changes = reviewChanges(a, b);
  const lead = b.bottlenecks[0];
  const main = b.tasks.find((t) => t.id === lead?.taskId);
  const apply = (choice: "A" | "B") => {
    try {
      save(
        adopt(c, choice, reason),
        choice + "안을 채택했습니다. 새 기준으로 보고서를 작성할 수 있습니다.",
      );
    } catch (e) {
      notify(warn(e));
    }
  };
  const bad = !taskList.safeParse(draft.b).success;
  return (
    <>
      <div className="split">
        <section className="panel">
          <div className="line spread">
            <h2>업무별 편집</h2>
            <em>기준 v{draft.base}</em>
          </div>
          <label>
            비교할 업무
            <select
              value={t.id}
              onChange={(e) => save({ ...c, selectedId: e.target.value })}
            >
              {draft.b.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.id}　{i.title}
                </option>
              ))}
            </select>
          </label>
          <Edit
            pending={draft.a.some(
              (a) => a.id === t.id && a.state === "approval_pending",
            )}
            t={t}
            items={draft.b}
            onChange={(patch) => {
              const next = {
                ...draft,
                b: draft.b.map((i) => (i.id === t.id ? { ...i, ...patch } : i)),
              };
              save({
                ...c,
                draft:
                  JSON.stringify(next.a) === JSON.stringify(next.b)
                    ? undefined
                    : next,
              });
            }}
          />
          <small>
            보고 가능은 진행 가능과 완료를 합한 수입니다. 수정안은 채택 전까지
            확정 업무와 보고서에 반영되지 않습니다.
          </small>
          <Source task={t} />
        </section>
        <section className="panel">
          <div className="line spread">
            <h2>대안 비교</h2>
            <em>수정안 미리보기</em>
          </div>
          <table>
            <thead>
              <tr>
                <th>지표</th>
                <th>기준 A</th>
                <th>수정 B</th>
                <th>증감</th>
              </tr>
            </thead>
            <tbody>
              {(["highRisk", "delayed", "reportReady"] as const).map(
                (key, i) => {
                  const diff = b.metrics[key] - a.metrics[key];
                  return (
                    <tr key={key}>
                      <td>{["고위험", "기한 경과", "보고 가능"][i]}</td>
                      <td>{a.metrics[key]}</td>
                      <td>{b.metrics[key]}</td>
                      <td>
                        {diff > 0 ? "+" : ""}
                        {diff}
                      </td>
                    </tr>
                  );
                },
              )}
            </tbody>
          </table>
          {lead && main ? (
            <p className="focus">
              <button onClick={() => save({ ...c, selectedId: main.id })}>
                대표 병목 · {main.title}
              </button>
              <br />
              {lead.reason} 후속 영향 {lead.impactCount}건<br />
              {b.tasks
                .filter((x) => main.downstreamIds.includes(x.id))
                .map((x) => x.title)
                .join(" · ")}
            </p>
          ) : (
            <p>수정안에 대표 병목이 없습니다.</p>
          )}
          {changes.length ? (
            changes.map((x) => (
              <p key={x.id}>
                <b>{x.title}</b>　{x.fields.join(" · ")}
              </p>
            ))
          ) : (
            <p>업무의 기한이나 담당을 변경하면 차이가 여기에 표시됩니다.</p>
          )}
          {bad && (
            <p role="alert">
              업무명·담당·기한 또는 선행 업무의 완료 상태를 확인하세요.
            </p>
          )}
          {c.draft && (
            <>
              <label data-guide="reason">
                채택 사유
                <input
                  maxLength={100}
                  value={reason}
                  placeholder="예시와 관련된 사유만 입력"
                  onChange={(e) => save({ ...c, reason: e.target.value })}
                />
              </label>
              <div className="line">
                <button
                  data-guide="cancel-compare"
                  onClick={() => {
                    save({ ...c, draft: undefined, reason: "" });
                  }}
                >
                  비교 취소
                </button>
                {(["A", "B"] as const).map((x) => (
                  <button
                    data-guide={x === "B" ? "adopt" : "keep-current"}
                    className={x === "B" ? "primary" : ""}
                    key={x}
                    disabled={!reason.trim() || bad || !changes.length}
                    onClick={() => apply(x)}
                  >
                    {x}안 채택
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
      <section className="panel">
        <div className="line spread">
          <h2>채택 기록 · 최근 5건</h2>
          <button
            disabled={!c.decisions.length}
            onClick={() =>
              download(
                new Blob([JSON.stringify(c.decisions, null, 2)], {
                  type: "application/json",
                }),
                "review.json",
              )
            }
          >
            기록 내려받기
          </button>
        </div>
        <small>
          여섯 번째 기록부터 가장 오래된 기록이 지워집니다. 복원은 비교 화면에만
          적용됩니다. 다시 채택하면 현재 업무 전체가 해당 시점의 안으로
          교체됩니다.
        </small>
        {c.decisions.map((r) => (
          <div key={r.at} className="entry line spread">
            <div>
              <b>
                v{r.version} · {r.choice}안 채택
              </b>
              　{r.reason}
              <small>{new Date(r.at).toLocaleString("ko-KR")}</small>
            </div>
            <button
              disabled={!!c.draft}
              onClick={() => {
                if (
                  confirm(
                    "당시 두 안을 열까요? 다시 채택하면 이후에 등록한 업무도 교체됩니다.",
                  )
                ) {
                  save({
                    ...c,
                    reason: "",
                    draft: { base: c.version, a: r.a, b: r.b },
                  });
                  window.scrollTo(0, 0);
                }
              }}
            >
              <RotateCcw size={14} />
              비교 복원
            </button>
          </div>
        ))}
      </section>
    </>
  );
}

export function Report({ c, save, notify, go }: Props) {
  const [busy, setBusy] = useState(false);
  const { done, open, body } = reportData(c);
  const weekly = c.format === formats[0];
  const end = weekEnd(c.monday);
  const invalid = weekly && (!end || end > TODAY);
  const text = "[합성 자료 · 시연용 초안]\n" + body;
  const numbers = hasTypedCounts(c.note);
  const ready = c.reviewed && !numbers && !invalid && c.tasks.length > 0;
  async function exportFile() {
    setBusy(true);
    try {
      const r = await fetch("/api/demo/hwpx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: c.format, text }),
      });
      if (!r.ok) throw new Error("HWPX 생성 실패 · 잠시 후 다시 시도하세요.");
      download(await r.blob(), "report-v" + c.version + ".hwpx");
      notify("HWPX 파일을 생성했습니다.");
    } catch (e) {
      notify(warn(e));
    } finally {
      setBusy(false);
    }
  }
  function csv() {
    const quote = (s: string) =>
      '"' + (/^[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
    const rows = [
      ["업무 번호", "업무명", "담당", "기한", "완료일"],
      ...[...open, ...done].map((t) => [
        t.id,
        t.title,
        t.owner,
        t.dueDate,
        t.completedOn ?? "",
      ]),
    ];
    download(
      new Blob(
        ["\uFEFF", rows.map((row) => row.map(quote).join(",")).join("\r\n")],
        { type: "text/csv" },
      ),
      "tasks-v" + c.version + ".csv",
    );
  }
  return (
    <>
      <div className="split wide">
        <section className="panel">
          <div className="line spread">
            <h2>보고서 미리보기</h2>
            <em>규칙 기반 집계</em>
          </div>
          <div className="line">
            {formats.map((f) => (
              <button
                aria-pressed={f === c.format}
                key={f}
                onClick={() => save({ ...c, format: f, reviewed: false })}
              >
                {f}
              </button>
            ))}
          </div>
          {weekly && (
            <label data-guide="monday">
              보고 주 시작일 · 월요일
              <input
                type="date"
                max={TODAY}
                value={c.monday}
                onChange={(e) =>
                  save({ ...c, monday: e.target.value, reviewed: false })
                }
              />
            </label>
          )}
          {invalid ? (
            <p role="alert">
              모의 기준일 이전에 끝나는 주의 월요일을 선택하세요.
            </p>
          ) : (
            <pre className="paper">{text}</pre>
          )}
          <label data-guide="note">
            검토 의견
            <textarea
              maxLength={500}
              rows={2}
              placeholder="집계 수치는 자동으로 반영됩니다."
              value={c.note}
              onChange={(e) =>
                save({ ...c, note: e.target.value, reviewed: false })
              }
            />
          </label>
          {numbers && (
            <p role="alert">
              의견에 직접 입력한 집계 수치는 검증할 수 없습니다.
              건수·인원·비율은 자동 집계만 사용하세요.
            </p>
          )}
          <label className="line" data-guide="check">
            <input
              type="checkbox"
              disabled={numbers || invalid || !c.tasks.length}
              checked={c.reviewed}
              onChange={(e) => save({ ...c, reviewed: e.target.checked })}
            />
            원문과 집계 수치를 대조했습니다.
          </label>
          <div className="line end">
            <button
              disabled={!ready}
              onClick={() =>
                (navigator.clipboard?.writeText(text) ?? Promise.reject())
                  .then(() => notify("복사했습니다."))
                  .catch(() =>
                    notify(
                      "복사가 차단됐습니다. 미리보기에서 직접 복사하세요.",
                    ),
                  )
              }
            >
              복사
            </button>
            <button disabled={!ready} onClick={csv}>
              CSV
            </button>
            <button disabled={!ready || busy} onClick={exportFile}>
              <Download size={14} />
              {busy ? "변환 중" : "HWPX"}
            </button>
            <button
              data-guide="keep"
              className="primary"
              disabled={!ready}
              onClick={() => {
                if (c.reports.some((r) => r.text === text))
                  return notify("동일한 버전이 이미 보관되어 있습니다.");
                save(
                  {
                    ...c,
                    reports: [
                      {
                        title: c.format,
                        text,
                        version: c.version,
                        at: new Date().toISOString(),
                      },
                      ...c.reports,
                    ],
                  },
                  "현재 탭에 검토본을 저장했습니다.",
                );
              }}
            >
              검토본 보관
            </button>
          </div>
          <small>
            HWPX는 보고문을 서버에 보내 파일로 변환합니다. 현재 탭에 보관한
            문서는 탭을 닫기 전에 내려받으세요.
          </small>
        </section>
        <section className="panel">
          <h2>보고 수치 근거</h2>
          <p>
            확정 업무를 기준으로 표시합니다.{" "}
            {c.draft ? "검토 중인 수정안은 제외됩니다." : ""}
          </p>
          {!c.tasks.length && (
            <button onClick={() => go(1)}>조치 등록하기</button>
          )}
          {[done, open].map((tasks, i) => (
            <div key={i} className="entry">
              <h3>
                {i ? "기준일 미완료" : weekly ? "기간 중 완료" : "완료"}　
                {tasks.length}건
              </h3>
              {tasks.map((t) => (
                <details key={t.id}>
                  <summary data-guide="source">
                    {t.id} · {t.title}
                  </summary>
                  <p>
                    {t.owner} · {t.dueDate}
                  </p>
                  <p className="whitespace-pre-wrap">원문　{t.source}</p>
                </details>
              ))}
            </div>
          ))}
          <div className="entry">
            <h3>보관한 검토본</h3>
            {c.reports.map((r) => (
              <details key={r.at}>
                <summary>
                  {r.title} v{r.version} ·{" "}
                  {new Date(r.at).toLocaleString("ko-KR")}
                  {r.version !== c.version ? " (이전 버전)" : ""}
                </summary>
                <pre className="paper">{r.text}</pre>
                <button
                  onClick={() => download(new Blob([r.text]), r.title + ".txt")}
                >
                  텍스트 저장
                </button>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
