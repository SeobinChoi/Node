"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  BookOpenText,
  CircleHelp,
  ClipboardCheck,
  Files,
  FolderOpen,
  Layers,
  ListChecks,
  Plus,
  Settings2,
  X,
} from "lucide-react";
import { newCase, evaluate, TODAY, type Case } from "@/lib/demo/meeting-flow";
import { readTab, writeTab } from "@/lib/demo/tab-storage";
import { Memo, Actions, Compare, Report } from "./Stages";
import { DemoIntro, DemoGuide, DemoRecap } from "./DemoIntro";
import "./flow.css";

const routes = [
  [
    "문서지원",
    "/military-ai-demo",
    "회의 메모에서 조치 후보를 선택하고 원문을 확인하세요.",
  ],
  [
    "사후조치",
    "/after-action-demo",
    "담당과 기한을 지정하고 확정한 업무의 진행 상태를 관리하세요.",
  ],
  [
    "과업상황",
    "/ops-radar-demo",
    "업무를 수정한 뒤 변경 전후를 비교하고 반영할 안을 선택하세요.",
  ],
  [
    "행정문서",
    "/admin-doc-demo",
    "확정된 업무만 집계합니다. 근거를 확인한 뒤 보고서를 내보내세요.",
  ],
];
const icons = [BookOpenText, ListChecks, Layers, Files];
const key = "meeting-cases-1";
// Bump the number to show the tutorial once more after a major rewrite.
const seenKey = "node:demo:guide-seen:1";
const initial = {
  active: "education",
  cases: [newCase("education", "교육 준비 회의", true)],
};
export type Props = {
  c: Case;
  save: (next: Case, msg?: string) => boolean;
  notify: (msg: string) => void;
  go: (i: number) => void;
};
// Open by itself once per browser, on whichever of the four pages comes first.
function firstVisit() {
  try {
    if (localStorage.getItem(seenKey)) return false;
    localStorage.setItem(seenKey, "1");
    return true;
  } catch {
    // Nothing can be remembered, so only a fresh entry from outside counts.
    const nav = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    if (nav?.type === "back_forward" || nav?.type === "reload") return false;
    const from = document.referrer ? new URL(document.referrer) : null;
    return (
      from?.origin !== location.origin ||
      !routes.some(([, path]) => path === from.pathname)
    );
  }
}
export function FlowShell({
  step,
  children,
}: {
  step: number;
  children: ReactNode;
}) {
  const params = useSearchParams();
  if (params.get("tools") === "1") return children;
  return <Workspace step={step} />;
}
function Workspace({ step }: { step: number }) {
  const [store, setStore] = useState(initial);
  const [intro, setIntro] = useState(false);
  const [recap, setRecap] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [message, notify] = useState("");
  const [settings, setSettings] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const load = () => {
      const saved = readTab(key, initial);
      setStore(saved?.cases?.length ? saved : initial);
      setReady(true);
      if (firstVisit()) setIntro(true);
    };
    load();
    window.addEventListener("pageshow", load);
    return () => window.removeEventListener("pageshow", load);
  }, []);
  const c = store.cases.find((a) => a.id === store.active) ?? store.cases[0];
  const commit = (next: typeof initial, msg = "") => {
    setStore(next);
    const ok = writeTab(key, next);
    setFailed(!ok);
    notify(
      ok
        ? msg
        : "탭에 저장할 수 없습니다. 이동 전에 내용을 복사하거나 저장 공간을 확보하세요.",
    );
    return ok;
  };
  const save: Props["save"] = (next, msg) =>
    commit(
      {
        ...store,
        cases: store.cases.map((x) => (x.id === next.id ? next : x)),
      },
      msg,
    );
  const go = (i: number) => {
    if (!failed) location.assign(routes[i][1]);
  };
  const props = { c, save, go, notify };
  const focusTrigger = () =>
    requestAnimationFrame(() => trigger.current?.focus());
  const endGuide = () => {
    save(
      { ...c, guided: false },
      "안내를 닫았습니다. 위쪽 ‘사용법’을 누르면 처음부터 다시 볼 수 있습니다.",
    );
    focusTrigger();
  };
  const [heading, path, description] = routes[step];
  const startDemo = () => {
    const fresh = store === initial;
    const name = fresh
      ? "교육 준비 회의"
      : "교육 준비 회의 · 시연 " + store.cases.length;
    const item = {
      ...newCase(fresh ? "education" : crypto.randomUUID(), name, true),
      guided: true,
      guideStep: "memo",
    };
    const next = {
      active: item.id,
      cases: fresh ? [item] : [item, ...store.cases],
    };
    setIntro(false);
    setRecap(false);
    setSettings(false);
    if (commit(next) && step !== 0) go(0);
    else window.scrollTo(0, 0);
  };
  const create = () => {
    const name = window.prompt("새 합성 사례 이름")?.trim().slice(0, 40);
    if (!name) return;
    const item = newCase(crypto.randomUUID(), name);
    commit(
      { active: item.id, cases: [item, ...store.cases] },
      "빈 사례를 만들었습니다. 문서지원에서 메모를 입력하세요.",
    );
    setSettings(false);
  };
  const view = evaluate(c.tasks);
  const counts = [
    c.tasks.length,
    c.tasks.filter((t) => t.state === "completed").length,
    view.metrics.delayed,
    c.candidates.filter(
      (t) => !c.tasks.some((j) => j.candidateId === t.candidateId),
    ).length,
  ];
  const Stage = [Memo, Actions, Compare, Report][step];
  return (
    <div lang="ko" className={c.guided ? "flow guided" : "flow"}>
      {ready && intro && (
        <DemoIntro
          returning={store !== initial}
          start={startDemo}
          dismiss={() => {
            setIntro(false);
            if (!c.guided) focusTrigger();
          }}
        />
      )}
      {recap && (
        <DemoRecap
          replay={startDemo}
          use={() => {
            setRecap(false);
            go(0);
          }}
          close={() => {
            setRecap(false);
            focusTrigger();
          }}
        />
      )}
      <header>
        <div className="frame">
          <div className="brand">
            <ClipboardCheck size={25} />
            업무지원
            <button
              ref={trigger}
              type="button"
              className="intro-trigger"
              aria-haspopup="dialog"
              disabled={!ready || failed}
              onClick={() => setIntro(true)}
            >
              <CircleHelp size={14} />
              사용법
            </button>
          </div>
          <nav aria-label="업무 단계">
            {routes.map(([name, href], i) => {
              const Icon = icons[i];
              return (
                <a
                  key={href}
                  aria-current={step === i ? "page" : undefined}
                  href={href}
                  onClick={(e) => {
                    if (failed) e.preventDefault();
                  }}
                >
                  <Icon size={17} />
                  {name}
                </a>
              );
            })}
          </nav>
          <a
            className="tools"
            onClick={(e) => {
              if (failed) e.preventDefault();
            }}
            href={path + "?tools=1"}
          >
            <FolderOpen size={16} />
            개별 도구
          </a>
        </div>
      </header>
      <main className="frame">
        <div className="casebar">
          <div className="line">
            <select
              aria-label="작업 사례"
              value={c.id}
              onChange={(e) => commit({ ...store, active: e.target.value })}
            >
              {store.cases.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <button onClick={create} disabled={!ready || failed}>
              <Plus size={15} />새 사례
            </button>
            <button
              aria-label="사례 관리"
              aria-expanded={settings}
              onClick={() => setSettings(!settings)}
            >
              <Settings2 size={16} />
            </button>
          </div>
          <small>
            모의 기준일 {TODAY}　·　{failed ? "저장 실패" : "현재 탭에만 보관"}
          </small>
        </div>
        {settings && (
          <div className="panel line">
            <button
              onClick={() => {
                const name = prompt("이름 변경", c.name)?.trim();
                if (name)
                  save({ ...c, name: name.slice(0, 40), reviewed: false });
              }}
            >
              이름 변경
            </button>
            <button
              onClick={() => {
                if (confirm("이 사례의 초안과 기록을 초기화할까요?"))
                  save(newCase(c.id, c.name, c.id === "education"));
              }}
            >
              초기화
            </button>
            {c.id !== "education" && (
              <button
                onClick={() => {
                  if (confirm("이 사례 전체를 삭제할까요?"))
                    commit({
                      active: "education",
                      cases: store.cases.filter((x) => x.id !== c.id),
                    });
                }}
              >
                사례 삭제
              </button>
            )}
            <small>탭을 닫기 전에 필요한 보고서를 내려받으세요.</small>
          </div>
        )}
        <div className="hero">
          <div>
            <h1>{heading}</h1>
            <p>{description}</p>
          </div>
          <div className="line">
            {step === 2 && (
              <a
                className="button"
                onClick={(e) => {
                  if (failed) e.preventDefault();
                }}
                href={path + "?tools=1"}
              >
                기존 상황 4종 · 그래프
              </a>
            )}
            {step !== 3 && !c.guided && (
              <button
                className="primary"
                disabled={failed || !ready}
                onClick={() => go(step + 1)}
              >
                {routes[step + 1][0]}
                {step === 1 ? "으로" : "로"} 이동
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
        {!ready ? (
          <p>사례를 불러오고 있습니다.</p>
        ) : (
          <>
            {c.guided && !intro && (
              <DemoGuide
                key={"guide-" + c.id}
                step={step}
                {...props}
                failed={failed}
                restart={startDemo}
                exit={endGuide}
                finish={() => {
                  save({ ...c, guided: false });
                  setRecap(true);
                }}
              />
            )}
            <section className="stats" aria-label="통합 현황">
              {["등록 업무", "완료", "기한 경과", "검토 후보"].map(
                (text, i) => (
                  <button
                    key={text}
                    onClick={() => {
                      if (failed) return;
                      const filter = ["전체", "완료", "기한 경과", "전체"][i];
                      const next = {
                        ...store,
                        cases: store.cases.map((m) =>
                          m.id === c.id ? { ...m, filter, person: "전체" } : m,
                        ),
                      };
                      if (!writeTab(key, next)) {
                        setFailed(true);
                        return;
                      }
                      setStore(next);
                      if (step !== 1)
                        location.assign(
                          routes[1][1] +
                            (i === 3 ? "#candidates" : "#register"),
                        );
                      else
                        document
                          .getElementById(i === 3 ? "candidates" : "register")
                          ?.scrollIntoView({ block: "center" });
                    }}
                  >
                    <span>{text}</span>
                    <strong>{counts[i]}</strong>
                  </button>
                ),
              )}
            </section>
            {message && (
              <div className="notice" role="status">
                {message}
                <button aria-label="알림 닫기" onClick={() => notify("")}>
                  <X size={14} />
                </button>
              </div>
            )}
            {failed && (
              <p role="alert">
                임시 저장 실패 · 현재 화면을 벗어나면 변경 내용이 사라집니다.
              </p>
            )}
            {step > 1 && !c.tasks.length && c.candidates.length > 0 && (
              <div className="panel line spread">
                <p>문서지원에서 메모와 후보를 확인하고 업무를 등록하세요.</p>
                <button className="primary" onClick={() => go(0)}>
                  메모와 후보 확인
                  <ArrowRight size={15} />
                </button>
              </div>
            )}
            <Stage key={c.id} {...props} />
            <details className="history">
              <summary>최근 변경 내역　{c.log.length}건</summary>
              {c.log.map((m, i) => (
                <p key={i}>
                  v{c.version - i}　{m}
                </p>
              ))}
            </details>
          </>
        )}
        <footer>
          공개 시연용 합성 자료만 사용하세요. 실제 개인정보와 내부 자료는
          입력하지 마세요. 탭을 닫으면 자료가 사라집니다.
        </footer>
      </main>
    </div>
  );
}
