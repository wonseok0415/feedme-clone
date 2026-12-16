import { Buffer } from "node:buffer";
import { describe, expect, test, vi } from "vitest";

import { ConvertError } from "@/lib/errors";
import {
  FETCH_LIMITS,
  type RawResponse,
  type RequestOnce,
  decodeHtml,
  fetchHtml,
  parseTargetUrl,
} from "@/lib/server/fetch-page";

const html = (body: string, headers: RawResponse["headers"] = {}): RawResponse => ({
  status: 200,
  headers: { "content-type": "text/html; charset=utf-8", ...headers },
  body: Buffer.from(body),
});
const redirect = (location: string): RawResponse => ({ status: 302, headers: { location }, body: Buffer.alloc(0) });

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (e) {
    return e instanceof ConvertError ? e.code : "other";
  }
  return "none";
}

describe("parseTargetUrl", () => {
  test.each(["", "not a url", "ftp://example.com/a", "javascript:alert(1)", "file:///etc/passwd", "http://u:p@example.com"])(
    "%j 는 invalid_url",
    (input) => {
      expect(() => parseTargetUrl(input)).toThrowError(expect.objectContaining({ code: "invalid_url" }));
    }
  );
  test("앞뒤 공백을 지우고 https를 받아들인다", () => {
    expect(parseTargetUrl("  https://example.com/a ").href).toBe("https://example.com/a");
  });
  test("문자열이 아니면 invalid_url", () => {
    expect(() => parseTargetUrl(undefined)).toThrowError(expect.objectContaining({ code: "invalid_url" }));
  });
});

describe("fetchHtml SSRF 차단", () => {
  test.each([
    "http://localhost/",
    "http://127.0.0.1/",
    "http://10.1.2.3/",
    "http://172.16.0.5/",
    "http://192.168.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://metadata.google.internal/",
  ])("%s 는 요청 전에 거부한다", async (u) => {
    const request = vi.fn<RequestOnce>();
    expect(await codeOf(fetchHtml(new URL(u), request))).toBe("blocked_address");
    expect(request).not.toHaveBeenCalled();
  });

  test("공개 주소가 내부 주소로 리다이렉트하면 거부한다", async () => {
    const request = vi
      .fn<RequestOnce>()
      .mockResolvedValueOnce(redirect("http://169.254.169.254/latest/meta-data/"));
    expect(await codeOf(fetchHtml(new URL("https://example.com/a"), request))).toBe("blocked_address");
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("상대 경로 리다이렉트는 따라가고, 내부 호스트로 가는 다단계도 거부한다", async () => {
    const request = vi
      .fn<RequestOnce>()
      .mockResolvedValueOnce(redirect("/b"))
      .mockResolvedValueOnce(redirect("http://localhost:3000/admin"));
    expect(await codeOf(fetchHtml(new URL("https://example.com/a"), request))).toBe("blocked_address");
    expect(request.mock.calls[1][0].href).toBe("https://example.com/b");
  });

  test("리다이렉트 횟수 한도를 넘으면 실패한다", async () => {
    const request = vi.fn<RequestOnce>().mockResolvedValue(redirect("/loop"));
    expect(await codeOf(fetchHtml(new URL("https://example.com/a"), request))).toBe("fetch_failed");
    expect(request).toHaveBeenCalledTimes(FETCH_LIMITS.maxRedirects + 1);
  });
});

describe("fetchHtml 응답 처리", () => {
  test("정상 HTML과 최종 URL을 돌려준다", async () => {
    const request = vi.fn<RequestOnce>().mockResolvedValueOnce(redirect("/b")).mockResolvedValueOnce(html("<p>안녕</p>"));
    const result = await fetchHtml(new URL("https://example.com/a"), request);
    expect(result.html).toBe("<p>안녕</p>");
    expect(result.finalUrl.href).toBe("https://example.com/b");
  });

  test.each([404, 500, 403])("상태 %i 는 http_error", async (status) => {
    const request = vi.fn<RequestOnce>().mockResolvedValue({ status, headers: {}, body: Buffer.alloc(0) });
    expect(await codeOf(fetchHtml(new URL("https://example.com/"), request))).toBe("http_error");
  });

  test("HTML이 아니면 not_html", async () => {
    const request = vi.fn<RequestOnce>().mockResolvedValue({
      status: 200,
      headers: { "content-type": "application/pdf" },
      body: Buffer.from("%PDF"),
    });
    expect(await codeOf(fetchHtml(new URL("https://example.com/a.pdf"), request))).toBe("not_html");
  });

  test("요청 단계의 오류(시간 초과 등)를 그대로 전달한다", async () => {
    const request = vi.fn<RequestOnce>().mockRejectedValue(new ConvertError("timeout"));
    expect(await codeOf(fetchHtml(new URL("https://example.com/"), request))).toBe("timeout");
  });
});

describe("decodeHtml", () => {
  test("UTF-8 한국어를 깨지 않고 읽는다", () => {
    expect(decodeHtml(Buffer.from("한국어 위키백과"), "text/html; charset=utf-8")).toBe("한국어 위키백과");
  });
  test("charset이 없으면 UTF-8로 읽는다", () => {
    expect(decodeHtml(Buffer.from("가나다"), "text/html")).toBe("가나다");
  });
  test("EUC-KR 헤더를 따른다", () => {
    const euckr = Buffer.from([0xb0, 0xa1, 0xb3, 0xaa, 0xb4, 0xd9]); // 가나다
    expect(decodeHtml(euckr, "text/html; charset=euc-kr")).toBe("가나다");
  });
  test("meta charset을 따른다", () => {
    const body = Buffer.concat([Buffer.from('<meta charset="euc-kr">'), Buffer.from([0xb0, 0xa1])]);
    expect(decodeHtml(body, "text/html")).toContain("가");
  });
  test("알 수 없는 charset이면 UTF-8로 돌아간다", () => {
    expect(decodeHtml(Buffer.from("abc"), "text/html; charset=bogus-9")).toBe("abc");
  });
});
