import { describe, expect, test } from "vitest";

import { buildExportText, buildFilename, buildLlmLaunch, buildLlmText } from "@/lib/export";

const conv = { url: "https://example.com/a", title: "제목", author: "홍길동", markdown: "본문입니다." };

describe("buildExportText", () => {
  test("머리말 뒤에 빈 줄을 두고 본문을 잇는다", () => {
    expect(buildExportText(conv)).toBe("# 제목\n저자: 홍길동\n원본: https://example.com/a\n\n본문입니다.");
  });
  test("모르는 제목과 저자의 줄은 생략한다", () => {
    expect(buildExportText({ ...conv, title: "", author: "" })).toBe("원본: https://example.com/a\n\n본문입니다.");
  });
});

describe("buildLlmText", () => {
  test("프롬프트, 빈 줄 둘, 내보내기 텍스트 순서", () => {
    expect(buildLlmText("요약해줘", "T")).toBe("요약해줘\n\n\nT");
  });
  test("프롬프트가 없거나 공백이면 붙이지 않는다", () => {
    expect(buildLlmText("", "T")).toBe("T");
    expect(buildLlmText("   ", "T")).toBe("T");
  });
});

describe("buildLlmLaunch", () => {
  test("짧으면 q 쿼리로 전체 텍스트를 싣는다", () => {
    const r = buildLlmLaunch("claude", "안녕 & 반가워");
    expect(r.mode).toBe("query");
    const q = new URL(r.url).searchParams.get("q");
    expect(q).toBe("안녕 & 반가워");
    expect(r.url.startsWith("https://claude.ai/new?q=")).toBe(true);
  });
  test("ChatGPT 주소", () => {
    expect(buildLlmLaunch("chatgpt", "x").url).toBe("https://chatgpt.com/?q=x");
  });
  test("길면 쿼리 없이 열고 전체 텍스트를 그대로 넘긴다(자르지 않는다)", () => {
    const text = "가".repeat(5000);
    const r = buildLlmLaunch("chatgpt", text);
    expect(r).toEqual({ mode: "clipboard", url: "https://chatgpt.com/", text });
  });
  test("한도 경계: 인코딩된 URL 길이가 한도와 같으면 쿼리, 하나 넘으면 폴백", () => {
    const base = "https://claude.ai/new?q=".length;
    expect(buildLlmLaunch("claude", "a".repeat(10), base + 10).mode).toBe("query");
    expect(buildLlmLaunch("claude", "a".repeat(11), base + 10).mode).toBe("clipboard");
  });
});

describe("buildFilename", () => {
  test("제목으로 만들고 금지 문자를 지운다", () => {
    expect(buildFilename('a/b: "c"?', "https://example.com")).toBe("a b c.md");
  });
  test("제목이 없으면 호스트 이름", () => {
    expect(buildFilename("", "https://ko.wikipedia.org/wiki/x")).toBe("ko.wikipedia.org.md");
    expect(buildFilename("  /:  ", "https://example.com")).toBe("example.com.md");
  });
});
