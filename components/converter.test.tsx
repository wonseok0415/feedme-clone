import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { Converter } from "@/components/converter";

const RESULT = {
  url: "https://example.com/post",
  title: "테스트 글",
  author: "홍길동",
  markdown: "## 소제목\n\n- 첫째\n- 둘째\n\n[링크](https://example.com/x)\n\n```\nconst a = 1;\n```",
};

let writeText: ReturnType<typeof vi.fn>;
let open: ReturnType<typeof vi.fn>;
let fetchMock: ReturnType<typeof vi.fn>;

function respond(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: () => Promise.resolve(body) });
}

beforeEach(() => {
  writeText = vi.fn().mockResolvedValue(undefined);
  open = vi.fn();
  fetchMock = vi.fn(() => respond(RESULT));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("open", open);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function convert(url = "https://example.com/post") {
  fireEvent.change(screen.getByLabelText("변환할 페이지 주소"), { target: { value: url } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  await screen.findByTestId("result");
}

const EXPORT_TEXT = "# 테스트 글\n저자: 홍길동\n원본: https://example.com/post\n\n" + RESULT.markdown;

test("결과가 없으면 내보내기 컨트롤이 모두 비활성이다 (기준 10)", () => {
  render(<Converter />);
  for (const name of ["복사하기", ".md", /ChatGPT로 열기/, /Claude로 열기/]) {
    expect(screen.getByRole("button", { name })).toBeDisabled();
  }
  expect(screen.getByRole("button", { name: "요약해줘" })).toBeDisabled();
});

test("변환하면 제목·저자 머리말과 서식 있는 본문이 보인다 (기준 2)", async () => {
  render(<Converter />);
  await convert();
  const result = screen.getByTestId("result");
  expect(within(result).getByRole("heading", { level: 1, name: "테스트 글" })).toBeInTheDocument();
  expect(within(result).getByText("저자 홍길동")).toBeInTheDocument();
  expect(within(result).getByRole("heading", { level: 2, name: "소제목" })).toBeInTheDocument();
  expect(within(result).getAllByRole("listitem")).toHaveLength(2);
  expect(within(result).getByRole("link", { name: "링크" })).toHaveAttribute("href", "https://example.com/x");
  expect(within(result).getByText("const a = 1;").closest("pre")).not.toBeNull();
});

test("변환 중에는 진행 상태가 보이고 변환 버튼이 중복 실행되지 않는다 (기준 10)", async () => {
  let resolve!: (v: unknown) => void;
  fetchMock.mockImplementation(() => new Promise((r) => (resolve = r)));
  render(<Converter />);
  fireEvent.change(screen.getByLabelText("변환할 페이지 주소"), { target: { value: "https://example.com/post" } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  const busy = await screen.findByRole("button", { name: "변환 중…" });
  expect(busy).toBeDisabled();
  fireEvent.click(busy);
  fireEvent.submit(screen.getByLabelText("변환할 페이지 주소").closest("form")!);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status", { name: "변환 중" })).toBeInTheDocument();
  await act(async () => resolve({ ok: true, json: () => Promise.resolve(RESULT) }));
  await screen.findByTestId("result");
});

test("오류 문구가 보이고 입력은 유지된다 (기준 9)", async () => {
  fetchMock.mockImplementation(() => respond({ code: "not_html", error: "HTML 페이지가 아닙니다." }, false));
  render(<Converter />);
  fireEvent.change(screen.getByLabelText("변환할 페이지 주소"), { target: { value: "https://example.com/a.pdf" } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  expect(await screen.findByText("HTML 페이지가 아닙니다.")).toBeInTheDocument();
  expect(screen.getByLabelText("변환할 페이지 주소")).toHaveValue("https://example.com/a.pdf");
});

test("네트워크 실패도 이해할 수 있는 문구로 안내한다 (기준 9)", async () => {
  fetchMock.mockRejectedValue(new TypeError("fail"));
  render(<Converter />);
  fireEvent.change(screen.getByLabelText("변환할 페이지 주소"), { target: { value: "https://example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "변환" }));
  expect(await screen.findByText(/서버에 연결하지 못했습니다/)).toBeInTheDocument();
  expect(screen.getByLabelText("변환할 페이지 주소")).toHaveValue("https://example.com");
});

test("복사하기는 프롬프트 없이 내보내기 텍스트만 복사한다 (기준 4)", async () => {
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "요약해줘" }));
  fireEvent.click(screen.getByRole("button", { name: "복사하기" }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith(EXPORT_TEXT));
});

test(".md 다운로드는 복사 텍스트와 같은 내용·제목 파일명이다 (기준 4)", async () => {
  let blob: Blob | undefined;
  URL.createObjectURL = vi.fn((b: Blob) => ((blob = b), "blob:x"));
  URL.revokeObjectURL = vi.fn();
  const names: string[] = [];
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "요약해줘" }));
  fireEvent.click(screen.getByRole("button", { name: ".md" }));
  expect(names).toEqual(["테스트 글.md"]);
  expect(await blob!.text()).toBe(EXPORT_TEXT);
  click.mockRestore();
});

test("프리셋을 고르면 LLM 링크의 본문 앞에 붙고, 다시 누르면 풀린다 (기준 5)", async () => {
  render(<Converter />);
  await convert();
  const chip = screen.getByRole("button", { name: "한국어로 번역해줘" });
  fireEvent.click(screen.getByRole("button", { name: "한국어로 번역해줘" }));
  fireEvent.click(screen.getByRole("button", { name: /Claude로 열기/ }));
  const q1 = new URL(open.mock.calls[0][0]).searchParams.get("q");
  expect(q1).toBe("한국어로 번역해줘\n\n\n" + EXPORT_TEXT);

  fireEvent.click(chip);
  fireEvent.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));
  expect(new URL(open.mock.calls[1][0]).searchParams.get("q")).toBe(EXPORT_TEXT);
  expect(open.mock.calls[1][0].startsWith("https://chatgpt.com/?q=")).toBe(true);
});

test("직접 입력: 입력란이 나타나고 문장이 붙으며, 비어 있으면 붙지 않는다 (기준 6)", async () => {
  render(<Converter />);
  await convert();
  expect(screen.queryByLabelText("직접 입력한 프롬프트")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  const box = screen.getByLabelText("직접 입력한 프롬프트");

  fireEvent.click(screen.getByRole("button", { name: /Claude로 열기/ }));
  expect(new URL(open.mock.calls[0][0]).searchParams.get("q")).toBe(EXPORT_TEXT);

  fireEvent.change(box, { target: { value: "표로 정리해줘" } });
  fireEvent.click(screen.getByRole("button", { name: /Claude로 열기/ }));
  expect(new URL(open.mock.calls[1][0]).searchParams.get("q")).toBe("표로 정리해줘\n\n\n" + EXPORT_TEXT);
});

test("긴 글은 쿼리 없이 열고 전체를 클립보드에 복사하며 붙여넣기를 안내한다 (기준 7)", async () => {
  const long = { ...RESULT, markdown: "가나다라".repeat(3000) };
  fetchMock.mockImplementation(() => respond(long));
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "요약해줘" }));
  fireEvent.click(screen.getByRole("button", { name: /ChatGPT로 열기/ }));
  expect(open.mock.calls[0][0]).toBe("https://chatgpt.com/");
  await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
  const copied = writeText.mock.calls[0][0] as string;
  expect(copied.startsWith("요약해줘\n\n\n# 테스트 글")).toBe(true);
  expect(copied.endsWith(long.markdown)).toBe(true);
  expect(await screen.findByText(/클립보드에 복사했습니다.*붙여넣으세요/)).toBeInTheDocument();
});

test("지우기는 입력·결과·프롬프트 선택·직접 입력 문장을 모두 비운다 (기준 3)", async () => {
  render(<Converter />);
  await convert();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  fireEvent.change(screen.getByLabelText("직접 입력한 프롬프트"), { target: { value: "메모" } });
  fireEvent.click(screen.getByRole("button", { name: "지우기" }));

  expect(screen.getByLabelText("변환할 페이지 주소")).toHaveValue("");
  expect(screen.queryByTestId("result")).toBeNull();
  expect(screen.queryByLabelText("직접 입력한 프롬프트")).toBeNull();
  expect(screen.getByRole("button", { name: "복사하기" })).toBeDisabled();

  await convert();
  fireEvent.click(screen.getByRole("button", { name: "직접 입력" }));
  expect(screen.getByLabelText("직접 입력한 프롬프트")).toHaveValue("");
});

test("안내 문구가 있다 (기준 12)", () => {
  render(<Converter />);
  expect(screen.getByText("프롬프트는 ChatGPT·Claude로 열 때만 붙습니다")).toBeInTheDocument();
});
