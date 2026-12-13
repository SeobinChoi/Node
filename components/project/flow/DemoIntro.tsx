"use client";

import { useEffect, useRef } from "react";
import {
  ArrowRight,
  BookOpenText,
  ChevronRight,
  Files,
  Layers,
  ListChecks,
  Play,
  X,
} from "lucide-react";
import type { Props } from "./FlowShell";

const steps = [
  { icon: BookOpenText, action: "메모 확인" },
  { icon: ListChecks, action: "업무 처리" },
  { icon: Layers, action: "대안 비교" },
  { icon: Files, action: "주간보고" },
];

export function DemoIntro({
  start,
  dismiss,
  returning,
}: {
  start: () => void;
  dismiss: () => void;
  returning: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    primary.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="demo-intro"
      aria-labelledby="intro-title"
      aria-describedby="intro-summary"
      onCancel={dismiss}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="intro-body">
        <div className="intro-top">
          <span>
            <Play size={14} fill="currentColor" />
            업무지원 통합 시연
          </span>
          <button type="button" onClick={dismiss} aria-label="안내 닫기">
            <X size={21} />
          </button>
        </div>
        <h2 id="intro-title">회의 메모부터 주간보고까지</h2>
        <p id="intro-summary">
          ‘교육 준비 회의’ 예시로 업무를 등록하고 기한을 바꾼 뒤, 보고서에
          어떻게 반영되는지 확인해 보세요.
        </p>
        <ol aria-label="시연 순서">
          {steps.map(({ icon: Icon, action }, i) => (
            <li key={action}>
              <Icon size={24} strokeWidth={1.8} />
              {action}
              {i < steps.length - 1 && (
                <ChevronRight className="intro-arrow" size={16} />
              )}
            </li>
          ))}
        </ol>
        <button
          ref={primary}
          type="button"
          className="primary intro-start"
          onClick={start}
        >
          통합 시연 시작 <ArrowRight size={19} />
        </button>
        <button className="intro-skip" type="button" onClick={dismiss}>
          {returning ? "현재 작업 이어가기" : "직접 둘러보기"}
        </button>
        <small>
          {returning
            ? "새 예시로 시작해도 기존 작업은 이 탭에 남습니다."
            : "로그인 없이 합성 자료로 진행하며, 작업은 현재 탭에만 보관됩니다."}
        </small>
      </div>
    </dialog>
  );
}

export function DemoGuide({ step, c, save, go }: Props & { step: number }) {
  const open = c.tasks.find((t) => t.state !== "completed") ?? c.tasks[0];
  const target = c.tasks.find((t) => t.id === "T-002") ?? open;
  const hasResult = !!c.decisions.length;
  let hint = "업무명과 기한을 확인하고 ‘선택 항목 등록’을 누르세요.";
  let next: number | undefined;
  let preset = false;
  if (!c.tasks.length && step !== 0) {
    hint = "먼저 문서지원에서 조치 후보를 등록하세요.";
    next = 0;
  } else if (step === 0 && c.tasks.length) {
    hint = "등록한 업무를 사후조치에서 확인하세요.";
    next = 1;
  } else if (step === 1) {
    if (c.draft) {
      hint = "검토 중인 변경안을 확인하세요.";
      next = 2;
    } else if (c.editing) {
      hint = "업무 수정을 저장하거나 취소하세요.";
    } else if (c.tasks.some((t) => t.state === "completed")) {
      hint = "완료 상태가 반영됐습니다. 다음은 기한 변경 전후의 비교입니다.";
      next = 2;
    } else hint = "조치 목록에서 첫 번째 업무의 ‘완료 처리’를 누르세요.";
  } else if (step === 2) {
    if (c.editing) {
      hint = "사후조치에서 수정을 먼저 마치세요.";
      next = 1;
    } else if (c.draft)
      hint = "기준 A와 수정 B의 차이를 확인하고 ‘B안 채택’을 누르세요.";
    else if (hasResult) {
      hint = "선택한 안을 반영했습니다. 보고서에서 업무별 근거를 확인하세요.";
      next = 3;
    } else {
      hint = "‘" + target.title + "’의 기한을 바꿔 지표를 비교해 보세요.";
      preset = true;
    }
  } else if (step === 3) {
    hint = c.reports.length
      ? "검토본을 이 탭에 보관했습니다. 필요하면 HWPX로 내려받으세요."
      : c.reviewed
        ? "‘검토본 보관’을 눌러 현재 보고서를 이 탭에 남기세요."
        : "보고 수치 근거에서 원문을 열고, 대조를 마친 뒤 확인란을 선택하세요.";
  }
  function preview() {
    const dueDate =
      target.dueDate === "2026-12-10" ? "2026-12-15" : "2026-12-10";
    save({
      ...c,
      selectedId: target.id,
      reason: target.title + " 기한 정정",
      draft: {
        base: c.version,
        a: c.tasks,
        b: c.tasks.map((t) => (t.id === target.id ? { ...t, dueDate } : t)),
      },
    });
  }
  return (
    <section className="demo-guide" aria-label="통합 시연 안내">
      <div className="guide-copy">
        <b>통합 시연 {step + 1} / 4</b>
        <p aria-live="polite">{hint}</p>
      </div>
      {step === 0 && !c.tasks.length && (
        <button
          className="jump-candidates"
          onClick={() =>
            document
              .getElementById("candidates")
              ?.scrollIntoView({ block: "start" })
          }
        >
          조치 후보 보기
        </button>
      )}
      {preset && (
        <button className="primary" onClick={preview}>
          기한 변경안 보기
          <ArrowRight size={16} />
        </button>
      )}
      {next !== undefined && (
        <button className="primary" onClick={() => go(next)}>
          {["문서지원으로", "사후조치로", "과업상황으로", "행정문서로"][next]}{" "}
          이동
          <ArrowRight size={16} />
        </button>
      )}
      <button
        type="button"
        className="end-guide"
        onClick={() => save({ ...c, guided: false })}
      >
        {step === 3 && c.reports.length ? "시연 마치기" : "안내 종료"}
      </button>
    </section>
  );
}
