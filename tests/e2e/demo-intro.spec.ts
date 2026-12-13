import { expect, test } from "@playwright/test";

for (const width of [1440, 390]) {
  test(
    "integrated intro walks through the sample without external writes at " +
      width,
    async ({ page }) => {
      test.setTimeout(45000);
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      const posts: string[] = [];
      page.on("request", (r) => {
        if (r.method() === "POST") posts.push(new URL(r.url()).pathname);
      });
      const btn = (name: string | RegExp) =>
        page.getByRole("button", { name, exact: typeof name === "string" });
      const dialog = page.getByRole("dialog", {
        name: "회의 메모부터 주간보고까지",
      });
      const snap = async (name: string) => {
        await page.evaluate(() => document.fonts.ready);
        if (process.env.INTRO_CAPTURES)
          await page.screenshot({
            path: process.env.INTRO_CAPTURES + "/" + name + width + ".png",
          });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).toBe(true);
      };
      await page.goto("/military-ai-demo");
      await expect(dialog).toBeVisible();
      await expect(btn("통합 시연 시작")).toBeFocused();
      await snap("welcome");
      await page.keyboard.press("Enter");
      await expect(dialog).toHaveCount(0);
      await expect(page.getByText("통합 시연 1 / 4")).toBeVisible();
      await snap("first");
      if (width === 390) {
        await btn("조치 후보 보기").click();
        await expect(btn(/선택 항목 등록/)).toBeInViewport();
      }
      await btn(/선택 항목 등록/).click();
      await btn("사후조치로 이동").click();
      await expect(page.getByText("통합 시연 2 / 4")).toBeVisible();
      await btn("완료 처리").first().click();
      await btn("과업상황으로 이동").click();
      await btn("기한 변경안 보기").click();
      await expect(page.getByLabel("채택 사유")).not.toHaveValue("");
      await btn("B안 채택").click();
      await btn("행정문서로 이동").click();
      await expect(page.getByText("통합 시연 4 / 4")).toBeVisible();
      await expect(page.locator(".paper").first()).toContainText(
        "기간 중 완료 1건 · 기준일 미완료 1건",
      );
      await page.getByLabel("원문과 집계").check();
      await btn("검토본 보관").click();
      await btn("시연 마치기").click();
      await page.getByRole("link", { name: "문서지원" }).click();
      await expect(page.locator(".stats strong").first()).toHaveText("2");
      await expect(dialog).toHaveCount(0);
      expect(posts).toEqual([]);
    },
  );
}
test("dismiss, reopen and restart without replacing another draft", async ({
  page,
}) => {
  await page.goto("/military-ai-demo");
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  const memo = page.getByLabel("회의 메모", { exact: true });
  await memo.fill("보존할 합성 회의");
  const reopen = page.getByRole("button", { name: "통합 시연", exact: true });
  await reopen.click();
  await page.getByRole("button", { name: "현재 작업 이어가기" }).click();
  await expect(memo).toHaveValue("보존할 합성 회의");
  await reopen.click();
  await page.getByRole("button", { name: "통합 시연 시작" }).click();
  await expect(memo).toHaveValue(/안내문 작성/);
  await page.reload();
  await expect(page.getByText("통합 시연 1 / 4")).toBeVisible();
  await expect(modal).toHaveCount(0);
  await page.getByLabel("작업 사례").selectOption("education");
  await expect(memo).toHaveValue("보존할 합성 회의");
});
