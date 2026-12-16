import { lookup as dnsLookup } from "node:dns";
import { Buffer } from "node:buffer";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import zlib from "node:zlib";

import { ConvertError } from "@/lib/errors";
import { isBlockedHostname, isBlockedIp } from "@/lib/ip-guard";

export const FETCH_LIMITS = { timeoutMs: 10_000, maxBytes: 5 * 1024 * 1024, maxRedirects: 5 };

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export type RawResponse = {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
};

export type RequestOnce = (url: URL, limits: typeof FETCH_LIMITS) => Promise<RawResponse>;

/** 입력 문자열을 검증해 http(s) URL로 바꾼다. */
export function parseTargetUrl(input: unknown): URL {
  if (typeof input !== "string") throw new ConvertError("invalid_url");
  const trimmed = input.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new ConvertError("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new ConvertError("invalid_url");
  if (url.username || url.password) throw new ConvertError("invalid_url");
  return url;
}

/** DNS 조회 이전에 확인할 수 있는 차단 조건(로컬 호스트 이름, IP 리터럴). */
export function assertPublicTarget(url: URL): void {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isBlockedHostname(host)) throw new ConvertError("blocked_address");
  if (isIP(host) && isBlockedIp(host)) throw new ConvertError("blocked_address");
}

/**
 * DNS 응답의 모든 주소를 검사하는 lookup. 연결에 쓰는 주소를 이 함수가 결정하므로
 * 검사와 접속 사이에 DNS가 바뀌어도(DNS rebinding) 내부 주소로 접속할 수 없다.
 */
const guardedLookup: typeof dnsLookup = ((hostname: string, options: unknown, callback: unknown) => {
  const cb = (typeof options === "function" ? options : callback) as (
    err: Error | null,
    address?: string | { address: string; family: number }[],
    family?: number
  ) => void;
  const opts = (typeof options === "object" && options ? options : {}) as { all?: boolean };
  dnsLookup(hostname, { all: true }, (err, addresses) => {
    if (err) return cb(err);
    if (addresses.length === 0 || addresses.some((a) => isBlockedIp(a.address))) {
      return cb(new ConvertError("blocked_address"));
    }
    if (opts.all) return cb(null, addresses);
    return cb(null, addresses[0].address, addresses[0].family);
  });
}) as typeof dnsLookup;

export const requestOnce: RequestOnce = (url, limits) =>
  new Promise<RawResponse>((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const req = transport.request(
      url,
      {
        method: "GET",
        lookup: guardedLookup,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "accept-language": "ko,en;q=0.8",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const headers = res.headers;
        if (status >= 300 && status < 400) {
          res.resume();
          return finish(() => resolve({ status, headers, body: Buffer.alloc(0) }));
        }

        const encoding = String(headers["content-encoding"] ?? "").toLowerCase();
        let stream: NodeJS.ReadableStream = res;
        if (encoding === "gzip") stream = res.pipe(zlib.createGunzip());
        else if (encoding === "deflate") stream = res.pipe(zlib.createInflate());
        else if (encoding === "br") stream = res.pipe(zlib.createBrotliDecompress());

        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > limits.maxBytes) {
            req.destroy();
            return finish(() => reject(new ConvertError("too_large")));
          }
          chunks.push(chunk);
        });
        stream.on("end", () => finish(() => resolve({ status, headers, body: Buffer.concat(chunks) })));
        stream.on("error", () => finish(() => reject(new ConvertError("fetch_failed"))));
      }
    );

    const timer = setTimeout(() => {
      req.destroy();
      finish(() => reject(new ConvertError("timeout")));
    }, limits.timeoutMs);

    req.on("error", (err) => {
      finish(() => reject(err instanceof ConvertError ? err : new ConvertError("fetch_failed")));
    });
    req.end();
  });

function headerValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

/** 본문 바이트를 Content-Type 또는 meta의 charset으로 디코딩한다(기본 UTF-8). */
export function decodeHtml(body: Buffer, contentType: string): string {
  let charset = contentType.match(/charset=["']?([\w-]+)/i)?.[1];
  if (!charset) {
    const head = body.subarray(0, 4096).toString("latin1");
    charset = head.match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1];
  }
  try {
    return new TextDecoder(charset ?? "utf-8").decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

/** URL을 가져와 HTML 문자열을 돌려준다. 리다이렉트의 각 단계도 같은 규칙으로 검사한다. */
export async function fetchHtml(
  target: URL,
  request: RequestOnce = requestOnce,
  limits = FETCH_LIMITS
): Promise<{ html: string; finalUrl: URL }> {
  let current = target;
  for (let hop = 0; hop <= limits.maxRedirects; hop++) {
    assertPublicTarget(current);
    const res = await request(current, limits);

    if (res.status >= 300 && res.status < 400) {
      const location = headerValue(res.headers.location);
      if (!location) throw new ConvertError("http_error");
      let next: URL;
      try {
        next = new URL(location, current);
      } catch {
        throw new ConvertError("fetch_failed");
      }
      if (next.protocol !== "http:" && next.protocol !== "https:") throw new ConvertError("blocked_address");
      current = next;
      continue;
    }

    if (res.status < 200 || res.status >= 300) throw new ConvertError("http_error");

    const contentType = headerValue(res.headers["content-type"]);
    if (!/^(text\/html|application\/xhtml\+xml)/i.test(contentType)) throw new ConvertError("not_html");

    return { html: decodeHtml(res.body, contentType), finalUrl: current };
  }
  throw new ConvertError("fetch_failed");
}
