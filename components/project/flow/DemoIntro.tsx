"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  Check,
  ChevronRight,
  CircleHelp,
  Crosshair,
  Files,
  Layers,
  ListChecks,
  X,
} from "lucide-react";
import type { Props } from "./FlowShell";
import {
  guideView,
  previewChange,
  RECAP,
  STEPS,
  STUCK,
  subject,
  TOTAL,
} from "./guide-steps";

const steps = [
  { icon: BookOpenText, action: "메모 확인" },
  { icon: ListChecks, action: "업무 처리" },
  { icon: Layers, action: "전후 비교" },
  { icon: Files, action: "주간보고" },
];

function Modal({
  label,
  close,
  children,
}: {
  label: string;
  close: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector<HTMLElement>(".intro-start")?.focus({
      preventScroll: true,
    });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="demo-intro"
      aria-labelledby="intro-title"
      aria-describedby="intro-summary"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="intro-body">
        <div className="intro-top">
          <span>
            <CircleHelp size={16} />
            {label}
          </span>
          <button type="button" onClick={close} aria-label="안내 닫기">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function DemoIntro({
  start,
  dismiss,
  returning,
}: {
  start: () => void;
  dismiss: () => void;
  returning: boolean;
}) {
  return (
    <Modal label={"사용법 · 1 / " + TOTAL} close={dismiss}>
      <h2 id="intro-title">회의 메모부터 주간보고까지</h2>
      <p id="intro-summary">
        회의에서 적은 메모가 보고서가 되는 과정을 예시로 따라 해 봅니다. 화면에{" "}
        <mark>주황색 테두리</mark>로 표시된 버튼을 안내대로 누르면 됩니다.
      </p>
      <ol aria-label="진행 순서">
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
      <small>
        {returning
          ? "새 예시로 시작하며, 지금까지 한 작업은 이 탭에 그대로 남습니다."
          : "연습용으로 만든 가짜 자료이니 잘못 눌러도 괜찮습니다."}{" "}
        실제 자료는 입력하지 마세요.
      </small>
      <div className="intro-actions">
        <button type="button" className="primary intro-start" onClick={start}>
          따라 하기 시작 <ArrowRight size={19} />
        </button>
        <button className="intro-skip" type="button" onClick={dismiss}>
          {returning ? "하던 작업 계속하기" : "혼자 둘러보기"}
        </button>
      </div>
    </Modal>
  );
}

export function DemoRecap({
  replay,
  use,
  close,
}: {
  replay: () => void;
  use: () => void;
  close: () => void;
}) {
  return (
    <Modal label="사용법 · 완료" close={close}>
      <h2 id="intro-title">끝까지 해 보셨습니다</h2>
      <p id="intro-summary">네 화면에서 하는 일을 정리하면 이렇습니다.</p>
      <ol className="recap" aria-label="배운 내용">
        {RECAP.map(([name, text], i) => {
          const Icon = steps[i].icon;
          return (
            <li key={name}>
              <Icon size={20} strokeWidth={1.8} />
              <span>
                <b>{name}</b> {text}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="recap-next">
        직접 해 보려면 ‘문서지원’ 화면에서 ‘새 사례’를 누르고 꾸며 낸 메모를
        적어 보세요.
      </p>
      <small>
        탭을 닫으면 만든 자료가 모두 사라집니다. 실제 자료는 입력하지 마세요.
      </small>
      <div className="intro-actions">
        <button type="button" className="primary intro-start" onClick={use}>
          직접 사용해 보기 <ArrowRight size={19} />
        </button>
        <button className="intro-skip" type="button" onClick={replay}>
          다시 보기
        </button>
      </div>
    </Modal>
  );
}

const EDGE = 12;
const isTyping = (el: Element | null) =>
  !!el?.matches("textarea, select, input:not([type=checkbox])");
const controlOf = (el: HTMLElement | null) =>
  el?.matches("button, input, textarea, summary")
    ? el
    : (el?.querySelector<HTMLElement>("input, textarea, button") ?? null);

type GuideProps = Props & {
  step: number;
  failed: boolean;
  restart: () => void;
  exit: () => void;
  finish: () => void;
};
// Non-modal coach card. It rings the real control and never acts on its own.
export function DemoGuide({
  step: page,
  c,
  save,
  go,
  failed,
  restart,
  exit,
  finish,
}: GuideProps) {
  const card = useRef<HTMLElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const forward = useRef<HTMLButtonElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const placed = useRef(false);
  const [opened, setOpened] = useState(false);
  const [stuck, setStuck] = useState(false);
  const terms = useRef<HTMLDetailsElement>(null);
  const plan = guideView(c, page, opened);
  const { index, id, done, target: wanted, look } = plan;
  const view = stuck ? { ...plan, ...STUCK, terms: [] } : plan;

  // Direct style writes keep the card in step with scrolling without rerendering.
  const place = useCallback(() => {
    const el = card.current;
    if (!el) return;
    const root = el.closest<HTMLElement>(".flow")!;
    const spot = target.current?.isConnected ? target.current : null;
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    // Never sit on the page menu while it is on screen.
    const menu = root.querySelector("header")!.getBoundingClientRect().bottom;
    const clamp = (top: number) =>
      Math.min(
        Math.max(top, EDGE, menu + EDGE),
        height - el.offsetHeight - EDGE,
      ) + "px";
    const dock = () => {
      el.dataset.docked = "";
      el.style.left = el.style.top = "";
      root.style.setProperty("--guide-space", el.offsetHeight + 28 + "px");
    };
    if (width <= 900) dock();
    else if (spot) {
      delete el.dataset.docked;
      const rect = spot.getBoundingClientRect();
      const area = (spot.closest(".panel") ?? spot).getBoundingClientRect();
      const w = el.offsetWidth;
      const left =
        area.right + EDGE + w + EDGE <= width
          ? area.right + EDGE
          : area.left - EDGE - w >= EDGE
            ? area.left - EDGE - w
            : undefined;
      if (left === undefined) dock();
      else {
        el.style.left = left + "px";
        el.style.top = clamp(rect.top + rect.height / 2 - el.offsetHeight / 2);
        root.style.removeProperty("--guide-space");
        placed.current = true;
      }
    } else if (
      !placed.current ||
      parseFloat(el.style.left) + el.offsetWidth > width
    )
      dock();
    else el.style.top = clamp(parseFloat(el.style.top));
    const free =
      el.dataset.docked === undefined ? height : el.getBoundingClientRect().top;
    const rect = spot?.getBoundingClientRect();
    // Tall targets count as visible while a usable part of them is on screen.
    const seen = rect
      ? Math.min(rect.bottom, free) - Math.max(rect.top, 0)
      : Infinity;
    const away = !!rect && seen < Math.min(rect.height, 80);
    el.toggleAttribute("data-away", away);
  }, []);

  const reveal = useCallback(
    (instant = false) => {
      const spot = target.current;
      const el = card.current;
      if (!spot || !el) return;
      place();
      const free =
        (el.dataset.docked === undefined
          ? window.innerHeight
          : el.getBoundingClientRect().top) - EDGE;
      const own = spot.getBoundingClientRect();
      const panel = (spot.closest(".panel") ?? spot).getBoundingClientRect();
      const entry = spot.closest(".entry")?.getBoundingClientRect();
      // Rows the visitor has to read before pressing, such as checked candidates.
      const rows = Array.from(
        document.querySelectorAll(
          '[data-guide-with="' + spot.dataset.guide + '"]',
        ),
        (el) => el.getBoundingClientRect(),
      );
      const top = Math.min(own.top, ...rows.map((r) => r.top));
      const bottom = Math.max(own.bottom, ...rows.map((r) => r.bottom));
      const group = rows.length ? { top, bottom, height: bottom - top } : null;
      // Show as much context as fits, down to the control alone.
      const box =
        [panel, group, entry].find((b) => b && b.height <= free - EDGE) ?? own;
      if (box.top >= EDGE && box.bottom <= free) return;
      const low = own.top - panel.top > panel.height / 2;
      const delta =
        box === own && low && own.height < free - EDGE
          ? own.bottom - free + EDGE
          : box.top - Math.min(EDGE * 2, Math.max(EDGE, free - box.height));
      // Absolute, so a press during an earlier smooth scroll cannot overshoot.
      window.scrollTo({
        top: window.scrollY + delta,
        behavior:
          instant || matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
      });
    },
    [place],
  );

  // Stage controls remount as the case changes, so look the target up each render.
  const find = () => {
    const spot = wanted
      ? document.querySelector<HTMLElement>(
          '.flow [data-guide="' + wanted + '"]',
        )
      : null;
    const control = controlOf(spot);
    const lost =
      !!wanted && !look && (!control || control.matches(":disabled"));
    setStuck(lost);
    target.current = lost ? null : spot;
    return target.current;
  };
  useLayoutEffect(() => {
    // Whether the control is usable is only known from the committed DOM.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const spot = find();
    spot?.setAttribute("data-guide-active", look ? "look" : "press");
    place();
    return () => spot?.removeAttribute("data-guide-active");
  });
  useEffect(() => {
    let frame = 0;
    const queue = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const root = card.current!.closest<HTMLElement>(".flow")!;
    const watch = new ResizeObserver(queue);
    watch.observe(card.current!);
    watch.observe(root);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      root.style.removeProperty("--guide-space");
    };
  }, [place]);

  // A new step: read it out by focusing the card, then bring its control into view.
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
  }, [index]);
  // Arriving from another page needs no animation.
  const arrived = useRef(false);
  useEffect(() => {
    if (wanted && !stuck) reveal(!arrived.current);
    arrived.current = true;
  }, [index, wanted, stuck, reveal]);
  // Acting often disables or removes the control, so hand focus to 다음.
  const was = useRef({ index, done });
  useEffect(() => {
    const before = was.current;
    was.current = { index, done };
    if (before.index !== index || before.done || !done) return;
    if (!isTyping(document.activeElement))
      forward.current?.focus({ preventScroll: true });
  }, [index, done]);

  useEffect(() => {
    const toggle = (e: Event) => {
      const el = e.target;
      if (
        el instanceof HTMLDetailsElement &&
        el.open &&
        el.querySelector('[data-guide="source"]')
      )
        setOpened(true);
    };
    document.addEventListener("toggle", toggle, true);
    return () => document.removeEventListener("toggle", toggle, true);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !e.defaultPrevented &&
        !e.isComposing &&
        !isTyping(document.activeElement) &&
        !document.querySelector("dialog[open]")
      )
        exit();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [exit]);

  // Open the comparison form on the task the card talks about.
  const task = subject(c);
  const align =
    page === 2 &&
    id === "preview" &&
    !done &&
    !!task &&
    c.selectedId !== task.id;
  useEffect(() => {
    if (align) save({ ...c, selectedId: task!.id });
  });

  const move = (to: number) => {
    const next = STEPS[to];
    if (save({ ...c, guideStep: next.id }) && next.stage !== page)
      go(next.stage);
  };
  const act = () => {
    const a = view.action!;
    if (a.kind === "go") go(a.stage);
    else if (a.kind === "restart") restart();
    else save(previewChange(c));
  };
  const last = index === STEPS.length - 1;
  return (
    <section ref={card} className="guide-card" aria-label="사용법 안내">
      <div className="guide-top">
        <b>
          {view.no} / {TOTAL}
        </b>
        <progress aria-hidden="true" max={TOTAL} value={view.no} />
        <button type="button" className="guide-exit" onClick={exit}>
          건너뛰기
        </button>
      </div>
      <div
        ref={head}
        className="guide-text"
        tabIndex={-1}
        role="group"
        aria-label={TOTAL + "단계 중 " + view.no + "단계"}
        aria-describedby="guide-title guide-body"
      >
        <h2 id="guide-title">
          {done && <Check size={18} strokeWidth={3} aria-hidden="true" />}
          {view.title}
        </h2>
        <p id="guide-body">{view.body}</p>
      </div>
      <p className="sr-only" role="status">
        {done || stuck ? view.title : ""}
      </p>
      {failed && (
        <p role="alert" className="guide-warn">
          이 브라우저가 임시 저장을 막고 있어 다음 화면으로 넘어갈 수 없습니다.
          다른 브라우저나 일반 창에서 열어 주세요.
        </p>
      )}
      {view.terms.length > 0 && (
        <details
          key={id}
          ref={terms}
          className="guide-terms"
          onToggle={() => reveal()}
        >
          <summary>낱말 풀이</summary>
          <dl>
            {view.terms.map(([word, text]) => (
              <div key={word}>
                <dt>{word}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <div className="guide-buttons">
        {index > 0 && (
          <button
            type="button"
            disabled={failed}
            onClick={() => move(index - 1)}
          >
            <ArrowLeft size={15} />
            이전
          </button>
        )}
        {wanted && !stuck && (
          <button
            type="button"
            className="guide-locate"
            onClick={() => {
              // The control matters more than an open glossary.
              if (terms.current) terms.current.open = false;
              reveal();
              controlOf(target.current)?.focus({ preventScroll: true });
            }}
          >
            <Crosshair size={15} />
            표시된 곳으로 이동
          </button>
        )}
        {view.action && (
          <button
            type="button"
            className="primary guide-act"
            disabled={failed && view.action.kind === "go"}
            onClick={act}
          >
            {view.action.label}
          </button>
        )}
        <button
          ref={forward}
          type="button"
          className={"guide-next" + (view.canNext ? " primary" : "")}
          disabled={!view.canNext || (failed && !last)}
          onClick={() => (last ? finish() : move(index + 1))}
        >
          {last ? "완료" : "다음"}
          {last ? <Check size={15} /> : <ArrowRight size={15} />}
        </button>
      </div>
    </section>
  );
}
