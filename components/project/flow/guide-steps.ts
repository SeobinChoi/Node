import {
  evaluate,
  hasTypedCounts,
  TODAY,
  weekEnd,
} from "@/lib/demo/meeting-flow";
import type { Case, Item } from "@/lib/demo/meeting-flow";

// Copy and rules for the beginner tutorial. Everything here is a pure function
// of the saved case, so reload, Back and direct URLs land on a sensible step.
export const TOTAL = 8; // The welcome dialog is step 1.
export const STAGES = ["문서지원", "사후조치", "과업상황", "행정문서"];

export type StepId =
  | "memo"
  | "register"
  | "complete"
  | "preview"
  | "adopt"
  | "source"
  | "check"
  | "keep";
type Step = { id: StepId; no: number; stage: number };
// Step 7 has two halves: open the source, then confirm it.
export const STEPS: Step[] = [
  { id: "memo", no: 2, stage: 0 },
  { id: "register", no: 3, stage: 0 },
  { id: "complete", no: 4, stage: 1 },
  { id: "preview", no: 5, stage: 2 },
  { id: "adopt", no: 6, stage: 2 },
  { id: "source", no: 7, stage: 3 },
  { id: "check", no: 7, stage: 3 },
  { id: "keep", no: 8, stage: 3 },
];

export type GuideAction =
  | { kind: "go"; stage: number; label: string }
  | { kind: "preview"; label: string }
  | { kind: "restart"; label: string };
export type GuideView = {
  index: number;
  id: StepId;
  no: number;
  stage: number;
  title: string;
  body: string;
  terms: [string, string][];
  // Matches a data-guide attribute in Stages.tsx.
  target?: string;
  // The target is only for reading; the button to press is in the card.
  look?: boolean;
  done: boolean;
  canNext: boolean;
  action?: GuideAction;
};

const day = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return m && d ? m + "월 " + d + "일" : "날짜 없음";
};
const quote = (s: string) => "‘" + s + "’";
// Korean "with" depends on whether the name ends in a consonant.
const withName = (s: string) => {
  const code = s.trim().charCodeAt(s.trim().length - 1) - 0xac00;
  const open = code >= 0 && code < 11172 && code % 28 === 0;
  return s.trim() + (open ? "와" : "과");
};
const base = day(TODAY);
const late: [string, string] = [
  "기한 경과",
  "마감일이 기준일(" + base + ")보다 앞인데 아직 끝나지 않은 업무",
];

// The task the comparison steps talk about: an overdue one shows the most.
export function subject(c: Case): Item | undefined {
  const open = c.tasks.filter((t) => t.state !== "completed");
  return (
    c.tasks.find((t) => t.id === c.selectedId) ??
    open.find((t) => t.dueDate < TODAY) ??
    open[0] ??
    c.tasks[0]
  );
}
const AGREED = "2026-12-15";
export const sampleDate = (t: Item) =>
  t.dueDate === AGREED ? "2026-12-17" : AGREED;

export function previewChange(c: Case): Case {
  const target = subject(c);
  if (!target || c.draft) return c;
  const dueDate = sampleDate(target);
  return {
    ...c,
    selectedId: target.id,
    reason: withName(target.owner) + " 협의해 마감일 조정",
    draft: {
      base: c.version,
      a: c.tasks,
      b: c.tasks.map((t) => (t.id === target.id ? { ...t, dueDate } : t)),
    },
  };
}

// Compare the same three figures the table shows, and describe only real changes.
export function compareEffect(before: Item[], after: Item[]) {
  const a = evaluate(before).metrics;
  const b = evaluate(after).metrics;
  const rows = [
    { name: "마감이 지난 업무(기한 경과)", key: "delayed", good: -1 },
    { name: "보고할 수 있는 업무(보고 가능)", key: "reportReady", good: 1 },
    { name: "위험도가 높은 업무(고위험)", key: "highRisk", good: -1 },
  ] as const;
  const moved = rows.filter((r) => a[r.key] !== b[r.key]);
  const text = moved
    .map((r, i) => {
      const up = b[r.key] > a[r.key];
      const last = i === moved.length - 1;
      return (
        r.name +
        (i ? "는 " : "가 ") +
        a[r.key] +
        "건에서 " +
        b[r.key] +
        "건으로 " +
        (last ? (up ? "늘어납니다." : "줄어듭니다.") : up ? "늘고, " : "줄고, ")
      );
    })
    .join("");
  const worse = moved.some((r) => (b[r.key] - a[r.key]) * r.good < 0);
  return {
    text: text ? "B를 고르면 " + text : "B를 골라도 표의 숫자는 그대로입니다.",
    worse,
  };
}

function isDone(id: StepId, c: Case, opened: boolean) {
  switch (id) {
    case "memo":
      return false;
    case "register":
      return c.tasks.length > 0;
    case "complete":
      return c.tasks.some((t) => t.state === "completed");
    case "preview":
      return !!c.draft || c.decisions.length > 0;
    case "adopt":
      return !c.draft && c.decisions.length > 0;
    case "source":
      return opened;
    case "check":
      return c.reviewed;
    case "keep":
      return c.reports.length > 0;
  }
}
const at = (id: StepId) => STEPS.findIndex((s) => s.id === id);

function locate(c: Case, page: number, opened: boolean) {
  let i = STEPS.findIndex((s) => s.id === c.guideStep);
  if (i < 0) {
    // A case saved before this field existed: continue from its real state.
    i = c.tasks.length
      ? STEPS.findIndex((s) => s.id !== "memo" && !isDone(s.id, c, c.reviewed))
      : 0;
    if (i < 0) i = STEPS.length - 1;
  }
  // Fall back when the data a step needs is gone (reset, cancelled comparison…).
  if (i > at("register") && !c.tasks.length) i = at("register");
  if (i === at("adopt") && !c.draft && !c.decisions.length) i = at("preview");
  if (i === at("keep") && !c.reviewed && !c.reports.length) i = at("check");
  // The visitor finished steps and used the page menu instead of 다음.
  while (
    STEPS[i].stage !== page &&
    i < STEPS.length - 1 &&
    isDone(STEPS[i].id, c, opened)
  )
    i++;
  return i;
}

const goTo = (stage: number): GuideAction => ({
  kind: "go",
  stage,
  label: STAGES[stage] + " 화면으로 이동",
});

export function guideView(c: Case, page: number, opened = false): GuideView {
  const index = locate(c, page, opened);
  const { id, no, stage } = STEPS[index];
  const done = isDone(id, c, opened);
  const make = (
    title: string,
    body: string,
    rest: Partial<GuideView> = {},
  ): GuideView => ({
    index,
    id,
    no,
    stage,
    title,
    body,
    terms: [],
    done,
    canNext: done || id === "memo",
    ...rest,
  });
  const next = STEPS[index + 1];
  const onward =
    next && next.stage !== stage
      ? "‘다음’을 누르면 " + quote(STAGES[next.stage]) + " 화면으로 이동합니다."
      : "";

  if (c.editing && !done && page === 1 && stage > 0)
    return make(
      "‘수정 저장’이나 ‘취소’를 누르세요",
      "수정 중인 업무가 있어 다른 버튼이 잠겨 있습니다. 먼저 수정을 마쳐 주세요.",
      { target: "edit-save" },
    );
  if (c.draft && id === "complete" && !done)
    return page === 2
      ? make(
          "‘비교 취소’를 누르세요",
          "비교 중인 변경안이 있어 ‘완료 처리’가 잠겨 있습니다. 비교는 뒤에서 다시 해 봅니다.",
          { target: "cancel-compare" },
        )
      : make(
          "비교 중인 변경안을 먼저 정리하세요",
          "변경안이 있어 ‘완료 처리’가 잠겨 있습니다. ‘과업상황’ 화면에서 비교를 취소하면 풀립니다.",
          { action: goTo(2) },
        );
  if (stage !== page && !done)
    return make(
      "이 단계는 " + quote(STAGES[stage]) + " 화면에 있습니다",
      "아래 버튼을 누르면 이어서 진행할 수 있습니다.",
      { canNext: false, action: goTo(stage) },
    );

  switch (id) {
    case "memo":
      return make(
        "회의 메모를 읽고 ‘다음’을 누르세요",
        "한 줄이 할 일 하나입니다. 할 일, 담당 팀, 마감일 순서로 적혀 있습니다.",
        {
          target: "memo",
          look: true,
          terms: [
            [
              "AI로 후보 추출",
              "메모를 외부 AI(Gemini)로 보내 할 일을 찾는 기능입니다. 이 연습에서는 쓰지 않습니다.",
            ],
          ],
        },
      );
    case "register": {
      if (done)
        return make("업무 " + c.tasks.length + "건이 등록됐습니다", onward);
      const left = c.candidates;
      const picked = left.filter((i) => i.selected);
      if (c.method === "메모 수정 중" ? !c.memo.trim() : !left.length)
        return make(
          "등록할 내용이 없습니다",
          "예시를 새로 불러오면 이어서 연습할 수 있습니다. 지금 작업은 그대로 남습니다.",
          { action: { kind: "restart", label: "예시로 다시 시작" } },
        );
      if (c.method === "메모 수정 중")
        return make(
          "‘줄별 후보 만들기’를 누르세요",
          "메모가 바뀌어 할 일 목록을 다시 만들어야 합니다.",
          { target: "make-candidates" },
        );
      if (!picked.length)
        return make(
          "등록할 할 일을 하나 이상 체크하세요",
          "체크한 할 일만 실제 업무로 등록됩니다.",
          { target: "pick" },
        );
      if (picked.some((i) => !i.title.trim() || !i.owner.trim() || !i.dueDate))
        return make(
          "빈칸을 채우거나 체크를 푸세요",
          "체크한 할 일에는 업무명, 담당, 기한이 모두 있어야 등록할 수 있습니다.",
          { target: "candidate-fix" },
        );
      return make(
        "‘선택 항목 등록’을 누르세요",
        "‘조치 후보’는 메모에서 찾은 할 일 목록입니다. 체크된 " +
          picked.length +
          "건만 실제 업무로 등록됩니다.",
        { target: "register" },
      );
    }
    case "complete": {
      if (done)
        return make(
          "완료로 표시됐습니다",
          "완료한 업무는 보고서에 자동으로 집계됩니다. " + onward,
        );
      const shown = c.tasks.some(
        (t) =>
          (c.person === "전체" || t.owner === c.person) &&
          (c.filter === "기한 경과" ? t.dueDate < TODAY : c.filter !== "완료"),
      );
      if (!shown)
        return make(
          "‘필터 초기화’를 누르세요",
          "보기 조건 때문에 업무가 가려져 있습니다. 누르면 모두 다시 보입니다.",
          { target: "filter-reset" },
        );
      return make(
        "표시된 ‘완료 처리’를 누르세요",
        "이 화면에서는 업무마다 누가, 언제까지, 어디까지 했는지 봅니다. 첫 업무가 끝났다고 표시해 봅시다.",
        { target: "complete", terms: [late] },
      );
    }
    case "preview": {
      if (done && !c.draft) {
        // Looking back after the decision: nothing here is a trial any more.
        const { a, b, choice } = c.decisions[0];
        const kept = "결정한 내용은 이 단계를 다시 봐도 그대로입니다.";
        const old = a.find((t) =>
          b.some((x) => x.id === t.id && x.dueDate !== t.dueDate),
        );
        if (choice === "A")
          return make(
            "바꾸지 않기로 결정했습니다",
            "A안을 골라 업무는 바꾸기 전 그대로입니다. " + kept,
          );
        return make(
          "변경안을 이미 반영했습니다",
          (old
            ? quote(old.title) +
              "의 마감일이 " +
              day(old.dueDate) +
              "에서 " +
              day(b.find((x) => x.id === old.id)!.dueDate) +
              "로 바뀌었습니다. "
            : "B안의 내용이 업무에 반영됐습니다. ") + kept,
        );
      }
      if (done)
        return make(
          "시험용 변경안이 만들어졌습니다",
          "아직 실제 업무는 바뀌지 않았습니다. ‘다음’을 눌러 바꾸기 전과 후를 비교하세요.",
        );
      if (c.editing)
        return make(
          "수정 중인 업무를 먼저 마치세요",
          "‘사후조치’ 화면에서 저장하거나 취소하면 비교할 수 있습니다.",
          { action: goTo(1) },
        );
      const t = subject(c)!;
      return make(
        "아래 ‘기한 변경안 보기’를 누르세요",
        (t.state !== "completed" && t.dueDate < TODAY ? "마감이 지난 " : "") +
          quote(t.title) +
          "의 마감일을 " +
          withName(t.owner) +
          " 협의해 " +
          day(t.dueDate) +
          "에서 " +
          day(sampleDate(t)) +
          (sampleDate(t) > t.dueDate ? "로 미룬다고" : "로 앞당긴다고") +
          " 해 봅시다. 실제로 바꾸기 전에 영향을 먼저 볼 수 있습니다.",
        {
          target: "due",
          look: true,
          action: { kind: "preview", label: "기한 변경안 보기" },
        },
      );
    }
    case "adopt": {
      if (done) {
        const { choice } = c.decisions[0];
        return make(
          choice + "안으로 결정했습니다",
          (choice === "B"
            ? "바뀐 내용이 업무에 반영됐습니다. "
            : "업무는 바꾸기 전 그대로입니다. ") + onward,
        );
      }
      const draft = c.draft!;
      const changed = JSON.stringify(draft.a) !== JSON.stringify(draft.b);
      if (
        !changed ||
        draft.b.some((t) => !t.title.trim() || !t.owner.trim() || !t.dueDate)
      )
        return make(
          "‘비교 취소’를 누르세요",
          "빈칸이 있거나 바뀐 내용이 없어 결정할 수 없습니다. 취소하면 예시 변경안을 다시 만들 수 있습니다.",
          { target: "cancel-compare" },
        );
      if (!c.reason?.trim())
        return make(
          "‘채택 사유’에 바꾸는 이유를 적으세요",
          "예를 들어 ‘담당 팀과 협의함’이라고 적으면 됩니다. 이유를 적어야 결정 버튼이 켜집니다.",
          { target: "reason" },
        );
      const effect = compareEffect(draft.a, draft.b);
      return make(
        effect.worse
          ? "차이를 보고 ‘A안 채택’을 누르세요"
          : "차이를 보고 ‘B안 채택’을 누르세요",
        "A는 지금 그대로, B는 바꾼 뒤입니다. " + effect.text,
        {
          target: effect.worse ? "keep-current" : "adopt",
          terms: [
            late,
            ["보고 가능", "지금 진행할 수 있거나 이미 끝난 업무의 수"],
            ["고위험", "위험도를 ‘높음’으로 정한, 아직 끝나지 않은 업무"],
            ["대표 병목", "뒤에 이어질 업무를 가장 많이 막고 있는 업무"],
          ],
        },
      );
    }
    case "source": {
      if (done)
        return make(
          "보고서의 근거를 확인하는 곳입니다",
          "업무를 누르면 회의 메모에 적혀 있던 줄이 그대로 나옵니다. 읽어 본 뒤 ‘다음’을 누르세요.",
        );
      return make(
        "표시된 업무 이름을 누르세요",
        "보고서에 적힌 업무가 어느 메모에서 나왔는지 확인할 수 있습니다. 누르면 메모 원문이 펼쳐집니다.",
        { target: "source" },
      );
    }
    case "check": {
      if (done)
        return make(
          "확인을 마쳤습니다",
          "이제 보고서를 보관할 수 있습니다. ‘다음’을 누르세요.",
        );
      if (hasTypedCounts(c.note))
        return make(
          "‘검토 의견’에서 숫자를 지우세요",
          "직접 적은 건수나 비율은 확인할 수 없어 확인란이 잠겨 있습니다.",
          { target: "note" },
        );
      const end = weekEnd(c.monday);
      if (c.format === "주간보고" && (!end || end > TODAY))
        return make(
          "‘보고 주 시작일’을 12월 7일로 고르세요",
          "기준일(" + base + ")보다 앞서 끝나는 주의 월요일이어야 합니다.",
          { target: "monday" },
        );
      return make(
        "표시된 확인란을 선택하세요",
        "사람이 메모와 보고서를 직접 비교했다는 표시입니다. 선택해야 보고서를 보관할 수 있습니다.",
        {
          target: "check",
          terms:
            c.decisions[0]?.choice === "B"
              ? [
                  [
                    "메모와 마감일이 다른 업무",
                    "‘과업상황’에서 B안으로 바꾼 내용입니다. 보고서에는 바꾼 마감일이 적힙니다.",
                  ],
                ]
              : [],
        },
      );
    }
    case "keep":
      if (done)
        return make(
          "보고서가 보관됐습니다",
          "‘보관한 검토본’ 목록에서 다시 볼 수 있습니다. ‘완료’를 누르면 배운 내용을 정리해 드립니다.",
        );
      return make(
        "‘검토본 보관’을 누르세요",
        "확인한 보고서를 지금 이 탭에 보관합니다. 탭을 닫으면 사라집니다.",
        {
          target: "keep",
          terms: [
            [
              "HWPX",
              "한글 프로그램에서 여는 문서 파일입니다. 누르면 보고서 글이 서버로 전송됩니다. 이 연습에서는 쓰지 않습니다.",
            ],
            [
              "CSV",
              "엑셀에서 여는 표 파일입니다. 이 연습에서는 쓰지 않습니다.",
            ],
          ],
        },
      );
  }
}

// Shown when the step's control is missing or locked after an off-script change.
export const STUCK = {
  title: "화면이 예시와 달라졌습니다",
  body: "이 단계의 버튼이 없거나 잠겨 있습니다. 방금 바꾼 내용을 되돌리거나 ‘사용법’에서 새 예시로 다시 시작하세요.",
  action: { kind: "restart", label: "예시로 다시 시작" } as GuideAction,
};

export const RECAP: [string, string][] = [
  ["문서지원", "회의 메모에서 할 일을 골라 업무로 등록합니다."],
  ["사후조치", "담당, 마감일, 완료 여부를 관리합니다."],
  ["과업상황", "바꾸기 전과 후를 비교하고 결정합니다."],
  ["행정문서", "근거를 확인하고 보고서를 보관합니다."],
];
