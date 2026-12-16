// @vitest-environment node
import http from "node:http";
import type { AddressInfo } from "node:net";
import zlib from "node:zlib";
import { afterAll, beforeAll, expect, test } from "vitest";

import { ConvertError } from "@/lib/errors";
import { requestOnce } from "@/lib/server/fetch-page";

let server: http.Server;
let base: string;
const limits = { timeoutMs: 300, maxBytes: 1000, maxRedirects: 5 };

beforeAll(async () => {
  server = http.createServer((req, res) => {
    if (req.url === "/slow") return; // 응답하지 않는다
    if (req.url === "/big") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end("a".repeat(5000));
    }
    if (req.url === "/gzip") {
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
      return res.end(zlib.gzipSync("<p>압축됨</p>"));
    }
    if (req.url === "/bomb") {
      res.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
      return res.end(zlib.gzipSync("a".repeat(100_000)));
    }
    if (req.url === "/redir") {
      res.writeHead(302, { location: "/x" });
      return res.end();
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(`<p>${req.headers["user-agent"]}</p>`);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof ConvertError ? e.code : "other";
  }
  return "none";
};

test("일반 브라우저 User-Agent를 보낸다", async () => {
  const res = await requestOnce(new URL(`${base}/`), limits);
  expect(res.body.toString()).toContain("Mozilla/5.0");
});

test("gzip 응답을 풀어서 돌려준다", async () => {
  const res = await requestOnce(new URL(`${base}/gzip`), limits);
  expect(res.body.toString()).toBe("<p>압축됨</p>");
});

test("리다이렉트는 따라가지 않고 상태와 location을 돌려준다", async () => {
  const res = await requestOnce(new URL(`${base}/redir`), limits);
  expect(res.status).toBe(302);
  expect(res.headers.location).toBe("/x");
});

test("응답이 없으면 timeout", async () => {
  expect(await code(requestOnce(new URL(`${base}/slow`), limits))).toBe("timeout");
});

test("크기 한도를 넘으면 too_large(압축을 푼 뒤 크기 기준)", async () => {
  expect(await code(requestOnce(new URL(`${base}/big`), limits))).toBe("too_large");
  expect(await code(requestOnce(new URL(`${base}/bomb`), limits))).toBe("too_large");
});

test("호스트 이름이 내부 주소로 풀리면 접속 전에 blocked_address(DNS 검사)", async () => {
  // localhost는 127.0.0.1로 풀린다. fetchHtml의 이름 검사를 건너뛰고 lookup 단계만 확인한다.
  const url = new URL(base);
  url.hostname = "localhost";
  expect(await code(requestOnce(url, limits))).toBe("blocked_address");
});
