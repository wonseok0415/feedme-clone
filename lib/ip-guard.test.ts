import { describe, expect, test } from "vitest";

import { isBlockedHostname, isBlockedIp } from "@/lib/ip-guard";

describe("isBlockedIp", () => {
  test.each([
    "127.0.0.1",
    "127.255.255.254",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "100.64.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::7f00:1",
    "64:ff9b::7f00:1",
  ])("%s 는 차단한다", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  test.each(["8.8.8.8", "172.15.0.1", "172.32.0.1", "93.184.216.34", "2606:4700::1111", "::ffff:8.8.8.8"])(
    "%s 는 허용한다",
    (ip) => {
      expect(isBlockedIp(ip)).toBe(false);
    }
  );

  test("IP가 아닌 문자열은 차단한다", () => {
    expect(isBlockedIp("example.com")).toBe(true);
  });
});

describe("isBlockedHostname", () => {
  test.each(["localhost", "LOCALHOST", "foo.localhost", "printer.local", "metadata.google.internal"])(
    "%s 는 차단한다",
    (h) => expect(isBlockedHostname(h)).toBe(true)
  );
  test("일반 도메인은 허용한다", () => {
    expect(isBlockedHostname("ko.wikipedia.org")).toBe(false);
  });
});
