import { expect, test, type Page } from "@playwright/test";

const routes = [
  "/military-ai-demo",
  "/after-action-demo",
  "/ops-radar-demo",
  "/admin-doc-demo",
];
const shots = process.env.INTRO_CAPTURES;
const card = (page: Page) => page.getByRole("region", { name: "사용법 안내" });
const inCard = (page: Page, name: string) =>
  card(page).getByRole("button", { name, exact: true });
const target = (page: Page) => page.locator("[data-guide-active]");
const welcome = (page: Page) =>
  page.getByRole("dialog", { name: "회의 메모부터 주간보고까지" });

function watch(page: Page) {
  const seen = { writes: [] as string[], errors: [] as string[], files: 0 };
  page.on("request", (r) => {
    if (r.method() !== "GET") seen.writes.push(r.method() + " " + r.url());
  });
  page.on("pageerror", (e) => seen.errors.push(e.message));
  page.on("download", () => seen.files++);
  return seen;
}
async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    let last = -1;
    let still = 0;
    while (still < 6) {
      await new Promise(requestAnimationFrame);
      still = window.scrollY === last ? still + 1 : 0;
      last = window.scrollY;
    }
  });
}
// The highlighted control must be on screen, clear of the card and clickable.
async function checkTarget(page: Page) {
  await settle(page);
  await expect(target(page)).toHaveCount(1);
  const r = await target(page).evaluate((el) => {
    const t = el.getBoundingClientRect();
    const g = document.querySelector(".guide-card")!.getBoundingClientRect();
    const hit = document.elementFromPoint(
      t.x + t.width / 2,
      t.y + t.height / 2,
    );
    return {
      inside:
        t.top >= 0 &&
        t.left >= 0 &&
        t.bottom <= innerHeight &&
        t.right <= innerWidth,
      covered: !(
        t.right <= g.left ||
        t.left >= g.right ||
        t.bottom <= g.top ||
        t.top >= g.bottom
      ),
      card:
        g.top >= 0 &&
        g.left >= 0 &&
        g.bottom <= innerHeight &&
        g.right <= innerWidth,
      hit: el.contains(hit),
    };
  });
  expect(r).toEqual({ inside: true, covered: false, card: true, hit: true });
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
}

const sizes = [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
  { width: 844, height: 390 }, // phone held sideways
  { width: 720, height: 450 }, // 1440 x 900 at 200% zoom
];
for (const size of sizes) {
  test(`a beginner finishes all eight steps by clicking at ${size.width}`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await page.setViewportSize(size);
    const seen = watch(page);
    let shot = 0;
    const snap = async (name: string) => {
      await settle(page);
      await noOverflow(page);
      if (shots)
        await page.screenshot({
          path: `${shots}/${size.width}-${String(++shot).padStart(2, "0")}-${name}.png`,
        });
    };
    const at = (n: number, title: string | RegExp) =>
      Promise.all([
        expect(card(page)).toContainText(n + " / 8"),
        expect(card(page).getByRole("heading")).toHaveText(title),
      ]);
    // Clicks the highlighted control itself, then reads the result and moves on.
    const act = async (name: string) => {
      await checkTarget(page);
      await expect(inCard(page, "다음")).toBeDisabled();
      await snap(name);
      await target(page).click();
      await expect(inCard(page, "다음")).toBeEnabled();
      await snap(name + "-done");
      await inCard(page, "다음").click();
    };

    await page.goto(routes[0]);
    await expect(welcome(page)).toContainText("1 / 8");
    await snap("welcome");
    await page.getByRole("button", { name: "따라 하기 시작" }).click();

    await at(2, "회의 메모를 읽고 ‘다음’을 누르세요");
    await checkTarget(page);
    await snap("memo");
    await inCard(page, "다음").click();

    await at(3, "‘선택 항목 등록’을 누르세요");
    await act("register");
    await expect(page).toHaveURL(routes[1]);
    await at(4, "표시된 ‘완료 처리’를 누르세요");
    await act("complete");
    await expect(page).toHaveURL(routes[2]);

    await at(5, "아래 ‘기한 변경안 보기’를 누르세요");
    await expect(card(page)).toContainText(
      "마감이 지난 ‘자료집 교정’의 마감일을 편집팀과 협의해 12월 12일에서 12월 15일로 미룬다고",
    );
    await checkTarget(page);
    await expect(target(page).locator("input")).toHaveValue("2026-12-12");
    await snap("preview");
    await inCard(page, "기한 변경안 보기").click();
    await expect(page.getByLabel("기한", { exact: true })).toHaveValue(
      "2026-12-15",
    );
    await snap("preview-done");
    await inCard(page, "다음").click();

    await at(6, "차이를 보고 ‘B안 채택’을 누르세요");
    // B must be better than A in the table, and the card must say the same.
    const row = async (name: string) =>
      (
        await page
          .getByRole("row", { name })
          .getByRole("cell")
          .allTextContents()
      )
        .slice(1, 3)
        .map(Number);
    expect(await row("고위험")).toEqual([0, 0]);
    expect(await row("기한 경과")).toEqual([1, 0]);
    expect(await row("보고 가능")).toEqual([1, 2]);
    await expect(card(page)).toContainText(
      "마감이 지난 업무(기한 경과)가 1건에서 0건으로 줄고, 보고할 수 있는 업무(보고 가능)는 1건에서 2건으로 늘어납니다.",
    );
    await expect(page.getByLabel("채택 사유")).toHaveValue(
      "편집팀과 협의해 마감일 조정",
    );
    await act("adopt");
    await expect(page).toHaveURL(routes[3]);

    await at(7, "표시된 업무 이름을 누르세요");
    await expect(page.locator(".paper").first()).toContainText(
      "[T-002] 자료집 교정 · 편집팀 · 기한 2026-12-15",
    );
    await act("source");
    await at(7, "표시된 확인란을 선택하세요");
    await act("check");

    await at(8, "‘검토본 보관’을 누르세요");
    await checkTarget(page);
    await expect(inCard(page, "완료")).toBeDisabled();
    await snap("keep");
    await target(page).click();
    await snap("keep-done");
    await inCard(page, "완료").click();
    await expect(
      page.getByRole("dialog", { name: "끝까지 해 보셨습니다" }),
    ).toBeVisible();
    await snap("recap");
    await page.getByRole("button", { name: "직접 사용해 보기" }).click();
    await expect(page).toHaveURL(routes[0]);
    await expect(page.locator(".stats strong")).toHaveText([
      "2",
      "1",
      "0",
      "1",
    ]);
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(seen).toEqual({ writes: [], errors: [], files: 0 });
  });
}

test("the whole tutorial works from the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const seen = watch(page);
  const press = async (name: string) => {
    // Tab only: every control has to be reachable from where focus was left.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      const text = await page.evaluate(() =>
        document.activeElement?.textContent?.trim(),
      );
      if (text === name) return page.keyboard.press("Enter");
    }
    throw new Error("not reachable by Tab: " + name);
  };
  const useTarget = async (k = "Enter") => {
    await expect(page.locator(".guide-text")).toBeFocused();
    await press("표시된 곳으로 이동");
    await checkTarget(page);
    expect(
      await target(page).evaluate((el) => el.contains(document.activeElement)),
    ).toBe(true);
    await page.keyboard.press(k);
  };
  const next = async (name = "다음") => {
    await expect(inCard(page, name)).toBeFocused();
    await page.keyboard.press("Enter");
  };
  await page.goto(routes[0]);
  await expect(
    page.getByRole("button", { name: "따라 하기 시작" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".guide-text")).toBeFocused();
  await press("다음");
  await useTarget();
  await next();
  await expect(page).toHaveURL(routes[1]);
  await useTarget();
  await next();
  await expect(page).toHaveURL(routes[2]);
  await expect(page.locator(".guide-text")).toBeFocused();
  await press("기한 변경안 보기");
  await next();
  await useTarget();
  await next();
  await expect(page).toHaveURL(routes[3]);
  await useTarget();
  await next();
  await useTarget("Space");
  await next();
  await useTarget();
  await next("완료");
  await expect(
    page.getByRole("button", { name: "직접 사용해 보기" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "사용법", exact: true }),
  ).toBeFocused();
  expect(seen).toEqual({ writes: [], errors: [], files: 0 });
});

for (const [i, route] of routes.entries()) {
  test(
    "opens once per browser and starts at the memo from " + route,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(route);
      await expect(welcome(page)).toBeVisible();
      await noOverflow(page);
      await page.keyboard.press("Escape");
      await expect(welcome(page)).toHaveCount(0);
      const help = page.getByRole("button", { name: "사용법", exact: true });
      await expect(help).toBeFocused();
      await expect(help).toBeInViewport();
      await page.reload();
      await expect(page.locator(".stats")).toBeVisible();
      await expect(welcome(page)).toHaveCount(0);
      await page.goto(routes[(i + 1) % 4]);
      await expect(page.locator(".stats")).toBeVisible();
      await expect(welcome(page)).toHaveCount(0);
      await page.goBack();
      await expect(page.locator(".stats")).toBeVisible();
      await expect(welcome(page)).toHaveCount(0);
      const other = await page.context().newPage();
      await other.goto(route);
      await expect(other.locator(".stats")).toBeVisible();
      await expect(welcome(other)).toHaveCount(0);
      await help.click();
      await page.getByRole("button", { name: "따라 하기 시작" }).click();
      await expect(page).toHaveURL(routes[0]);
      await expect(card(page)).toContainText("2 / 8");
    },
  );
}

test("the individual tools do not use up or show the first visit", async ({
  page,
}) => {
  await page.goto(routes[0] + "?tools=1");
  await expect(page.getByRole("main")).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
  await page.goto(routes[0]);
  await expect(welcome(page)).toBeVisible();
});

test("이전 explains earlier steps without undoing, and replay keeps old work", async ({
  page,
}) => {
  await page.goto(routes[0]);
  await page.getByRole("button", { name: "따라 하기 시작" }).click();
  await inCard(page, "다음").click();
  await target(page).click();
  await inCard(page, "다음").click();
  await expect(page).toHaveURL(routes[1]);
  await target(page).click();
  await inCard(page, "이전").click();
  await expect(page).toHaveURL(routes[0]);
  await expect(card(page)).toContainText("3 / 8");
  await expect(page.locator(".stats strong")).toHaveText(["2", "1", "1", "1"]);
  await page.reload();
  await expect(card(page)).toContainText("3 / 8");
  await inCard(page, "다음").click();
  await expect(card(page)).toContainText("4 / 8");
  await inCard(page, "다음").click();
  await expect(page).toHaveURL(routes[2]);

  await page.getByRole("button", { name: "사용법", exact: true }).click();
  await page.getByRole("button", { name: "하던 작업 계속하기" }).click();
  await expect(card(page)).toContainText("5 / 8");
  await page.getByRole("button", { name: "사용법", exact: true }).click();
  await page.getByRole("button", { name: "따라 하기 시작" }).click();
  await expect(page).toHaveURL(routes[0]);
  await expect(page.locator(".stats strong")).toHaveText(["0", "0", "0", "3"]);
  await inCard(page, "건너뛰기").click();
  await expect(card(page)).toHaveCount(0);
  await page.getByLabel("작업 사례").selectOption("education");
  await expect(page.locator(".stats strong")).toHaveText(["2", "1", "1", "1"]);
  await expect(card(page)).toContainText("5 / 8");
  await page.locator("h1").click();
  await page.keyboard.press("Escape");
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator(".stats strong")).toHaveText(["2", "1", "1", "1"]);
});

test("leaving the script always shows a way back", async ({ page }) => {
  await page.goto(routes[0]);
  await page.getByRole("button", { name: "따라 하기 시작" }).click();
  await inCard(page, "다음").click();
  const title = card(page).getByRole("heading");
  // Unticked candidates.
  await page.getByLabel("후보 1 선택").uncheck();
  await page.getByLabel("후보 2 선택").uncheck();
  await expect(title).toHaveText("등록할 할 일을 하나 이상 체크하세요");
  await target(page).click();
  // A blank owner.
  await page.getByLabel("후보 1 담당").fill("");
  await expect(title).toHaveText("빈칸을 채우거나 체크를 푸세요");
  await page.getByLabel("후보 1 담당").fill("교육팀");
  await page.getByLabel("후보 2 선택").check();
  // The page menu instead of 다음, first too early and then after acting.
  await page.getByRole("link", { name: "과업상황" }).click();
  await expect(title).toHaveText("이 단계는 ‘문서지원’ 화면에 있습니다");
  await inCard(page, "문서지원 화면으로 이동").click();
  await page.getByRole("button", { name: /선택 항목 등록/ }).click();
  await page.getByRole("link", { name: "사후조치" }).click();
  await expect(card(page)).toContainText("4 / 8");
  // An open edit locks the step.
  await page.getByRole("button", { name: "수정", exact: true }).first().click();
  await expect(title).toHaveText("‘수정 저장’이나 ‘취소’를 누르세요");
  await page.getByRole("button", { name: "취소", exact: true }).click();
  // A filter hides every task.
  await page.getByLabel("상태 필터").selectOption("완료");
  await expect(title).toHaveText("‘필터 초기화’를 누르세요");
  await target(page).click();
  await target(page).click();
  await page.getByRole("link", { name: "과업상황" }).click();
  await inCard(page, "기한 변경안 보기").click();
  await inCard(page, "다음").click();
  // A cancelled comparison, then a missing reason.
  await page.getByRole("button", { name: "비교 취소" }).click();
  await expect(card(page)).toContainText("5 / 8");
  await inCard(page, "기한 변경안 보기").click();
  await expect(card(page)).toContainText("6 / 8");
  await page.getByLabel("채택 사유").fill("");
  await expect(title).toHaveText("‘채택 사유’에 바꾸는 이유를 적으세요");
  await page.getByLabel("채택 사유").fill("마감일 정정");
  await expect(page.getByLabel("채택 사유")).toBeFocused();
  await target(page).click();
  // Browser Back shows where to go instead of an impossible instruction.
  await page.goBack();
  await expect(title).toHaveText("이 단계는 ‘행정문서’ 화면에 있습니다");
  await inCard(page, "행정문서 화면으로 이동").click();
  await page.getByLabel("검토 의견").fill("3건 완료");
  await target(page).or(page.locator('[data-guide="source"]')).first().click();
  await inCard(page, "다음").click();
  await expect(title).toHaveText("‘검토 의견’에서 숫자를 지우세요");
  // Scrolling away offers a way back to the control.
  await page.getByLabel("검토 의견").fill("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 390, height: 600 });
  const locate = inCard(page, "표시된 곳으로 이동");
  await expect(card(page)).toHaveAttribute("data-away", "");
  await locate.click();
  await checkTarget(page);
});

test("older saved cases and blocked storage keep working", async ({
  browser,
  baseURL,
}) => {
  const old = await browser.newPage();
  await old.goto(baseURL + routes[0]);
  await old.getByRole("button", { name: "따라 하기 시작" }).click();
  await old.getByRole("button", { name: /선택 항목 등록/ }).click();
  await old.evaluate(() => {
    const key = "node:demo:v2:meeting-cases-1";
    const saved = JSON.parse(sessionStorage.getItem(key)!);
    delete saved.cases[0].guideStep;
    sessionStorage.setItem(key, JSON.stringify(saved));
  });
  await old.goto(baseURL + routes[1]);
  await expect(card(old)).toContainText("4 / 8");
  await old.close();

  const locked = await browser.newPage();
  const seen = watch(locked);
  await locked.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
  });
  await locked.goto(baseURL + routes[0]);
  await locked.getByRole("button", { name: "따라 하기 시작" }).click();
  await expect(card(locked)).toContainText("임시 저장을 막고 있어");
  await locked.reload();
  await expect(locked.locator(".stats")).toBeVisible();
  await expect(welcome(locked)).toHaveCount(0);
  expect(seen.errors).toEqual([]);
  await locked.close();
});

test("scrolling is instant under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const real = window.scrollBy.bind(window);
    const log: unknown[] = ((window as unknown as { log: unknown[] }).log = []);
    window.scrollBy = ((o: ScrollToOptions) => {
      log.push(o.behavior);
      real(o);
    }) as typeof window.scrollBy;
  });
  await page.goto(routes[0]);
  await page.getByRole("button", { name: "따라 하기 시작" }).click();
  await inCard(page, "다음").click();
  await checkTarget(page);
  const log = await page.evaluate(
    () => (window as unknown as { log: string[] }).log,
  );
  expect(log.length).toBeGreaterThan(0);
  expect(new Set(log)).toEqual(new Set(["instant"]));
});
