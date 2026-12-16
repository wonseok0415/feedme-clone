import { expect, test } from "@playwright/test";

const RESULT = {
  url: "https://example.com/post",
  title: "테스트 글",
  author: "홍길동",
  markdown: "## 소제목\n\n" + "본문 문장입니다. ".repeat(400) + "\n\n- 끝",
};

test.beforeEach(async ({ page }) => {
  await page.route("**/api/convert", async (route) => {
    const { url } = route.request().postDataJSON();
    if (url.includes("bad")) {
      return route.fulfill({ status: 400, json: { code: "invalid_url", error: "주소 형식이 올바르지 않습니다." } });
    }
    return route.fulfill({ json: RESULT });
  });
});

test("변환하면 결과가 보이고, 끝까지 스크롤해도 내보내기 바가 보인다", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("URL to Markdown");
  await expect(page.getByRole("button", { name: "복사하기" })).toBeDisabled();

  await page.getByLabel("변환할 페이지 주소").fill("https://example.com/post");
  await page.getByRole("button", { name: "변환" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "테스트 글" })).toBeVisible();

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByRole("button", { name: "복사하기" })).toBeInViewport();
  await expect(page.getByText("프롬프트는 ChatGPT·Claude로 열 때만 붙습니다")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "끝" })).toBeInViewport();
});

test("오류 문구가 나오고 입력은 유지된다", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("변환할 페이지 주소").fill("bad");
  await page.getByRole("button", { name: "변환" }).click();
  await expect(page.locator("[data-slot=alert]")).toContainText("주소 형식이 올바르지 않습니다.");
  await expect(page.getByLabel("변환할 페이지 주소")).toHaveValue("bad");
});

test("다크모드 선택은 새로고침 뒤에도 유지된다", async ({ page }) => {
  const isDark = () => page.locator("html").evaluate((el) => el.classList.contains("dark"));
  await page.goto("/");
  const initial = await isDark();
  await page.getByRole("button", { name: "라이트·다크 모드 전환" }).click();
  expect(await isDark()).toBe(!initial);
  await page.reload();
  expect(await isDark()).toBe(!initial);
  await page.getByRole("button", { name: "라이트·다크 모드 전환" }).click();
  await page.reload();
  expect(await isDark()).toBe(initial);
});

test.describe("좁은 화면", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("네 버튼이 모두 보이고 칩은 가로로 스크롤된다", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("변환할 페이지 주소").fill("https://example.com/post");
    await page.getByRole("button", { name: "변환" }).click();
    await expect(page.getByTestId("result")).toBeVisible();
    for (const name of ["복사하기", ".md", /ChatGPT로 열기/, /Claude로 열기/]) {
      await expect(page.getByRole("button", { name })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.getByText("프롬프트는 ChatGPT·Claude로 열 때만 붙습니다")).toBeHidden();
    const scrollable = await page.getByTestId("prompt-chips").evaluate((el) => el.scrollWidth > el.clientWidth);
    expect(scrollable).toBe(true);
  });
});
