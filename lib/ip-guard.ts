import { isIP } from "node:net";

/** 사설망·로컬·링크 로컬·메타데이터 등 서버가 접속하면 안 되는 IP인지 판별한다. */
export function isBlockedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isBlockedIpv4(address);
  if (version === 6) return isBlockedIpv6(address);
  return true;
}

function isBlockedIpv4(address: string): boolean {
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 || // 0.0.0.0/8
    a === 10 || // 사설망
    a === 127 || // 루프백
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // 링크 로컬, 클라우드 메타데이터(169.254.169.254)
    (a === 172 && b >= 16 && b <= 31) || // 사설망
    (a === 192 && b === 168) || // 사설망
    (a === 192 && b === 0 && address.startsWith("192.0.0.")) ||
    (a === 198 && (b === 18 || b === 19)) || // 벤치마크
    a >= 224 // 멀티캐스트·예약·브로드캐스트
  );
}

function isBlockedIpv6(address: string): boolean {
  const lower = address.toLowerCase();
  if (lower === "::" || lower === "::1") return true;

  // IPv4 매핑 주소(::ffff:a.b.c.d 또는 ::ffff:xxxx:yyyy)는 내부 IPv4로 판정한다.
  const mapped = lower.match(/^::ffff:(.+)$/);
  if (mapped) {
    const rest = mapped[1];
    if (isIP(rest) === 4) return isBlockedIpv4(rest);
    const hex = rest.split(":");
    if (hex.length === 2) {
      const hi = parseInt(hex[0], 16);
      const lo = parseInt(hex[1], 16);
      return isBlockedIpv4(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return true;
  }

  // ::a.b.c.d 형태(IPv4 호환)와 NAT64(64:ff9b::/96)는 IPv4를 품고 있으므로 통째로 차단한다.
  if (/^::[0-9a-f:.]+$/.test(lower) || lower.startsWith("64:ff9b:")) return true;

  const first = parseInt(lower.split(":")[0] || "0", 16);
  return (
    (first & 0xfe00) === 0xfc00 || // fc00::/7 고유 로컬
    (first & 0xffc0) === 0xfe80 || // fe80::/10 링크 로컬
    (first & 0xff00) === 0xff00 // 멀티캐스트
  );
}

/** 호스트 이름 자체가 로컬 전용인지 확인한다(DNS 조회 전 1차 차단). */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  );
}
