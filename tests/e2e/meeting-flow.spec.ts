import { expect, test, type Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const dir = process.env.MEETING_EVIDENCE;
async function capture(page: Page, name: string, width: number) {
  await expect(page.locator(".stats")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  if (dir)
    await page.screenshot({
      path: dir + "/" + width + "-" + name + ".png",
      fullPage: true,
    });
}
for (const width of [1440, 390]) {
  test(
    "education case across four pages and matching exports " + width,
    async ({ page, context, browser, baseURL }) => {
      test.setTimeout(90000);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 980 });
      await context.grantPermissions(["clipboard-write", "clipboard-read"]);
      const errors: string[] = [],
        writes: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (r.method() === "POST" || r.url().includes("/api/demo/artifacts"))
          writes.push(new URL(r.url()).pathname);
      });
      const button = (name: string | RegExp) =>
        page.getByRole("button", { name, exact: typeof name === "string" });
      const step = async (name: string) => {
        await page.getByRole("link", { name, exact: true }).click();
        await expect(page.locator("h1")).toHaveText(name);
        await expect(page.locator(".stats")).toBeVisible();
      };
      const stats = async (values: string[]) =>
        expect(page.locator(".stats strong")).toHaveText(values);
      await page.goto("/military-ai-demo");
      await page.getByRole("button", { name: "안내 닫기" }).click();
      await stats(["0", "0", "0", "3"]);
      await capture(page, "memo", width);
      await button(/선택 항목 등록/).focus();
      await page.keyboard.press("Enter");
      await stats(["2", "0", "1", "1"]);
      await expect(button(/선택 항목 등록/)).toBeDisabled();
      const separate = await browser.newPage();
      await separate.goto(baseURL + "/after-action-demo");
      await expect(separate.locator(".stats strong")).toHaveText([
        "0",
        "0",
        "0",
        "3",
      ]);
      await separate.close();
      await step("사후조치");
      await page.reload();
      await stats(["2", "0", "1", "1"]);
      await button("완료 처리").first().click();
      await stats(["2", "1", "0", "1"]);
      await page.locator("article summary").first().click();
      await capture(page, "action", width);
      await step("과업상황");
      await page.getByLabel("비교할 업무").selectOption("T-002");
      await page.getByLabel("기한", { exact: true }).fill("2026-12-10");
      await page.getByLabel("채택 사유").fill("교정 마감일 정정");
      await page.reload();
      await expect(page.getByLabel("채택 사유")).toHaveValue(
        "교정 마감일 정정",
      );
      await capture(page, "compare", width);
      await step("행정문서");
      await expect(page.locator(".paper").first()).toContainText("2026-12-15");
      await page.goBack();
      await button("B안 채택").click();
      await stats(["2", "1", "1", "1"]);
      await expect(page.getByText("v2 · B안 채택")).toBeVisible();
      const save = async (name: string, file: string) => {
        const wait = page.waitForEvent("download", { timeout: 15000 });
        await button(name).click();
        const dl = await wait;
        if (dir && width === 1440) await dl.saveAs(dir + "/" + file);
        return (await dl.path())!;
      };
      await save("기록 내려받기", "review.json");
      await step("행정문서");
      const paper = page.locator(".paper").first();
      await expect(paper).toContainText("기간 중 완료 1건 · 기준일 미완료 1건");
      await expect(paper).toContainText("2026-12-10");
      await expect(paper).not.toContainText("홍보물");
      await page.getByText("T-002 · 자료집 교정", { exact: true }).click();
      await expect(page.getByText(/원문　자료집 교정/)).toBeVisible();
      await expect(button("HWPX")).toBeDisabled();
      await page.getByLabel("원문과 집계", { exact: false }).check();
      await capture(page, "report", width);
      await button("복사").click();
      const text = await page.evaluate(() => navigator.clipboard.readText());
      expect(text).toBe(await paper.textContent());
      if (dir && width === 1440) writeFileSync(dir + "/report.txt", text);
      const csv = await save("CSV", "tasks.csv");
      const rows = (await import("node:fs"))
        .readFileSync(csv, "utf8")
        .split("\r\n");
      expect(rows).toHaveLength(3);
      expect(rows[1]).toContain("T-002");
      expect(rows[2]).toContain("T-001");
      const hwpx = await save("HWPX", "report.hwpx");
      const xml = execFileSync("unzip", ["-p", hwpx, "Contents/section0.xml"], {
        encoding: "utf8",
      });
      for (const line of text.split("\n").filter(Boolean))
        expect(xml).toContain(line);
      await button("검토본 보관").click();
      await step("사후조치");
      await button("재개").click();
      await stats(["2", "0", "2", "1"]);
      await step("행정문서");
      await expect(paper).toContainText("기간 중 완료 0건 · 기준일 미완료 2건");
      await expect(button("HWPX")).toBeDisabled();
      await page.getByText(/이전 버전/).click();
      await expect(page.locator(".paper").last()).toHaveText(text);
      await capture(page, "reopen", width);
      await step("과업상황");
      page.once("dialog", (d) => d.accept());
      await button("비교 복원").click();
      await stats(["2", "0", "2", "1"]);
      await expect(button("비교 취소")).toBeVisible();
      await button("비교 취소").click();
      expect(errors).toEqual([]);
      expect(writes).toEqual(["/api/demo/hwpx"]);
      if (dir)
        writeFileSync(
          dir + "/" + width + "-requests.json",
          JSON.stringify({ posts: writes, sharedRequests: 0, errors }),
        );
    },
  );
}

test("mode and case drafts survive reload, no silent write on storage failure", async ({
  page,
}) => {
  await page.goto("/after-action-demo?tools=1");
  const source = page.locator("#afterAction-source");
  await source.fill("임시 회의 자료");
  await page.getByRole("button", { name: "주간", exact: true }).click();
  await source.fill("주간 합성 자료");
  await page.reload();
  await expect(source).toHaveValue("주간 합성 자료");
  await page.getByRole("button", { name: "사후검토", exact: true }).click();
  await expect(source).toHaveValue("임시 회의 자료");
  await page.goto("/military-ai-demo");
  await page.getByRole("button", { name: "안내 닫기" }).click();
  page.once("dialog", (d) => d.accept("다른 사례"));
  await page.getByRole("button", { name: "새 사례" }).click();
  const memo = page.getByLabel("회의 메모", { exact: true });
  await memo.fill("다른 회의");
  await page.reload();
  await expect(memo).toHaveValue("다른 회의");
  await page.getByLabel("작업 사례").selectOption("education");
  await expect(memo).toHaveValue(/안내문 작성/);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new Error("quota");
    };
  });
  await memo.fill("남아 있는 내용");
  await expect(memo).toHaveValue("남아 있는 내용");
  await expect(page.getByText(/임시 저장 실패/)).toBeVisible();
});

test("untrusted AI quantities and owners never populate a confirmed report", async ({
  page,
}) => {
  await page.route("**/api/demo/generate", (r) =>
    r.fulfill({
      json: {
        result: {
          model: "gemini-mock",
          summary: "완료 40건",
          workItems: [
            { title: "안내문 작성", owner: "잘못된 담당", dueDate: "내일" },
          ],
        },
      },
    }),
  );
  await page.goto("/military-ai-demo");
  await page.getByRole("button", { name: "안내 닫기" }).click();
  await page.getByRole("button", { name: "AI로 후보 추출" }).click();
  await expect(page.getByText(/담당 미확인 · 기한 미확인/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "검토 목록에 반영" }).click();
  await expect(page.getByLabel("후보 1 담당")).toHaveValue("");
  await page.getByLabel("후보 1 선택").check();
  await page.getByRole("button", { name: /선택 항목 등록/ }).click();
  await expect(page.locator(".stats strong").first()).toHaveText("0");
  await page.getByLabel("후보 1 담당").fill("교육팀");
  await page.getByLabel("후보 1 기한").fill("2026-12-11");
  await page.getByRole("button", { name: /선택 항목 등록/ }).click();
  await page.getByRole("link", { name: "행정문서" }).click();
  await expect(page.locator(".paper")).toContainText("완료 0건");
  await expect(page.locator(".paper")).not.toContainText("40건");
  await page.getByLabel("검토 의견").fill("40건 완료");
  await expect(page.getByRole("checkbox")).toBeDisabled();
});

test("delayed and failed AI responses leave changed drafts intact", async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/demo/generate", async (r) => {
    await wait;
    await r.fulfill({
      json: {
        result: { model: "gemini-mock", workItems: [{ title: "안내문 작성" }] },
      },
    });
  });
  await page.goto("/military-ai-demo");
  await page.getByRole("button", { name: "안내 닫기" }).click();
  const button = page.getByRole("button", { name: "AI로 후보 추출" });
  await button.click();
  const memo = page.getByLabel("회의 메모", { exact: true });
  await memo.fill("수정한 회의 메모");
  release();
  await expect(button).toBeEnabled();
  await expect(page.getByText("검토 목록에 반영")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /선택 항목 등록/ }),
  ).toBeDisabled();
  await page.route("**/api/demo/generate", (r) =>
    r.fulfill({ status: 503, json: { error: "실패" } }),
  );
  await button.click();
  await expect(page.getByText(/AI 추출 실패/)).toBeVisible();
  await expect(memo).toHaveValue("수정한 회의 메모");
  await expect(page.getByText(/줄별 정리 · AI 미사용/)).toBeVisible();
  await expect(page.getByLabel("후보 1 업무명")).toHaveValue("안내문 작성");
});
