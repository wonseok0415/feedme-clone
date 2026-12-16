import { beforeEach, describe, expect, test, vi } from "vitest";

import { ConvertError } from "@/lib/errors";

const convertUrl = vi.fn();
vi.mock("@/lib/server/convert", () => ({ convertUrl: (u: unknown) => convertUrl(u) }));

import { POST } from "@/app/api/convert/route";

const post = (body: BodyInit) =>
  POST(new Request("http://localhost/api/convert", { method: "POST", body, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  convertUrl.mockReset();
});

describe("POST /api/convert", () => {
  test("성공하면 변환 결과를 돌려준다", async () => {
    convertUrl.mockResolvedValue({ url: "https://e.com/", title: "t", author: "", markdown: "m" });
    const res = await post(JSON.stringify({ url: "https://e.com" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ title: "t", markdown: "m" });
    expect(convertUrl).toHaveBeenCalledWith("https://e.com");
  });

  test.each([
    ["invalid_url", 400],
    ["blocked_address", 400],
    ["not_html", 422],
    ["empty_content", 422],
    ["http_error", 502],
    ["timeout", 504],
  ] as const)("%s 는 %i 와 한국어 문구", async (code, status) => {
    convertUrl.mockRejectedValue(new ConvertError(code));
    const res = await post(JSON.stringify({ url: "x" }));
    expect(res.status).toBe(status);
    const body = await res.json();
    expect(body.code).toBe(code);
    expect(body.error).toMatch(/[가-힣]/);
  });

  test("JSON이 아닌 본문은 invalid_url", async () => {
    const res = await post("not json");
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("invalid_url");
  });

  test("예상 못 한 오류도 내부 정보 없이 502", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    convertUrl.mockRejectedValue(new Error("secret internals"));
    const res = await post(JSON.stringify({ url: "x" }));
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});
