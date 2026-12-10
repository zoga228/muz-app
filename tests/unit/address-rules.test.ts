import { describe, expect, it } from "vitest";
import { classifyAddress, inspectHostname, isPublicAddress } from "@/server/net/address-rules";

describe("правила адресов: IPv4", () => {
  it.each([
    // 0.0.0.0/8
    "0.0.0.0",
    "0.1.2.3",
    "0.255.255.255",
    // 10/8
    "10.0.0.0",
    "10.0.0.1",
    "10.255.255.255",
    // 100.64/10
    "100.64.0.0",
    "100.64.0.1",
    "100.127.255.255",
    // 127/8
    "127.0.0.0",
    "127.0.0.1",
    "127.1.2.3",
    "127.255.255.255",
    // 169.254/16, включая метаданные облака
    "169.254.0.0",
    "169.254.0.1",
    "169.254.169.254",
    "169.254.255.255",
    // 172.16/12
    "172.16.0.0",
    "172.16.0.1",
    "172.20.10.5",
    "172.31.255.255",
    // 192.0.0/24
    "192.0.0.0",
    "192.0.0.1",
    "192.0.0.255",
    // 192.0.2/24
    "192.0.2.0",
    "192.0.2.1",
    "192.0.2.255",
    // 192.168/16
    "192.168.0.0",
    "192.168.0.1",
    "192.168.1.1",
    "192.168.255.255",
    // 198.18/15
    "198.18.0.0",
    "198.18.0.1",
    "198.19.255.255",
    // 198.51.100/24
    "198.51.100.0",
    "198.51.100.1",
    "198.51.100.255",
    // 203.0.113/24
    "203.0.113.0",
    "203.0.113.1",
    "203.0.113.255",
    // 224/4
    "224.0.0.0",
    "224.0.0.1",
    "239.255.255.255",
    // 240/4
    "240.0.0.0",
    "240.0.0.1",
    "250.1.2.3",
    "255.255.255.254",
    // широковещательный
    "255.255.255.255",
    // устаревший ретранслятор 6to4
    "192.88.99.1",
  ])("запрещён %s", (address) => {
    expect(classifyAddress(address).allowed).toBe(false);
    expect(isPublicAddress(address)).toBe(false);
  });

  it.each([
    "1.1.1.1",
    "8.8.8.8",
    "9.255.255.255",
    "11.0.0.0",
    "93.184.216.34",
    "100.63.255.255",
    "100.128.0.0",
    "126.255.255.255",
    "128.0.0.0",
    "169.253.255.255",
    "169.255.0.0",
    "172.15.255.255",
    "172.32.0.0",
    "192.0.1.0",
    "192.0.3.0",
    "192.167.255.255",
    "192.169.0.0",
    "198.17.255.255",
    "198.20.0.0",
    "198.51.99.255",
    "198.51.101.0",
    "203.0.112.255",
    "203.0.114.0",
    "223.255.255.255",
  ])("разрешён %s", (address) => {
    expect(classifyAddress(address)).toEqual({ allowed: true, address, family: 4 });
  });

  it.each([
    ["восьмеричная запись", "0177.0.0.1"],
    ["шестнадцатеричная запись", "0x7f.0.0.1"],
    ["одно шестнадцатеричное число", "0x7f000001"],
    ["одно десятичное число", "2130706433"],
    ["короткая запись", "127.1"],
    ["метаданные облака десятичным числом", "2852039166"],
    ["частная сеть в восьмеричной записи", "012.0.0.1"],
    ["в квадратных скобках", "[127.0.0.1]"],
  ])("хитрая запись приводится к обычной и запрещается: %s", (_name, address) => {
    expect(classifyAddress(address).allowed).toBe(false);
  });

  it.each(["", "не адрес", "example.com", "1.2.3.4.5", "256.1.1.1", "1.2.3.4/24", "127.0.0.1:80"])(
    "не IP-адрес запрещён: «%s»",
    (address) => {
      expect(classifyAddress(address).allowed).toBe(false);
    },
  );
});

describe("правила адресов: IPv6", () => {
  it.each([
    ["неопределённый", "::"],
    ["локальный", "::1"],
    ["локальный, полная запись", "0:0:0:0:0:0:0:1"],
    ["fc00::/7", "fc00::1"],
    ["fc00::/7 (fd)", "fd12:3456:789a::1"],
    ["fc00::/7, верхняя граница", "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"],
    ["fe80::/10", "fe80::1"],
    ["fe80::/10, верхняя граница", "febf::1"],
    ["fe80 с зоной интерфейса", "fe80::1%eth0"],
    ["ff00::/8", "ff00::1"],
    ["ff00::/8 (ff02)", "ff02::1"],
    ["2001:db8::/32", "2001:db8::1"],
    ["2001:db8::/32, верхняя граница", "2001:db8:ffff:ffff:ffff:ffff:ffff:ffff"],
    ["IPv4-mapped на локальный", "::ffff:127.0.0.1"],
    ["IPv4-mapped в шестнадцатеричной записи", "::ffff:7f00:1"],
    ["IPv4-mapped на частную сеть", "::ffff:10.0.0.1"],
    ["IPv4-mapped на метаданные облака", "::ffff:169.254.169.254"],
    ["IPv4-mapped на 192.168", "::ffff:c0a8:101"],
    ["NAT64 на локальный", "64:ff9b::7f00:1"],
    ["NAT64 на частную сеть", "64:ff9b::10.0.0.1"],
    ["NAT64 на метаданные облака", "64:ff9b::a9fe:a9fe"],
    ["локальный NAT64", "64:ff9b:1::1"],
    ["6to4 на локальный", "2002:7f00:1::1"],
    ["6to4 на частную сеть", "2002:a00:1::1"],
    ["6to4 на 192.168", "2002:c0a8:101::"],
    ["IPv4-совместимая запись", "::127.0.0.1"],
    ["IPv4-совместимая запись публичного адреса", "::8.8.8.8"],
    ["SIIT ::ffff:0:a.b.c.d", "::ffff:0:127.0.0.1"],
    ["Teredo", "2001:0:4136:e378:8000:63bf:3fff:fdd2"],
    ["устаревшая частная сеть", "fec0::1"],
    ["диапазон «в никуда»", "100::1"],
    ["вне глобального диапазона", "4000::1"],
    ["в квадратных скобках", "[::1]"],
  ])("запрещён: %s (%s)", (_name, address) => {
    expect(classifyAddress(address).allowed).toBe(false);
  });

  it.each([
    ["глобальный", "2606:4700:4700::1111"],
    ["глобальный 2a00", "2a00:1450:4010:c0e::8a"],
    ["сосед 2001:db8::/32 снизу", "2001:db7:ffff::1"],
    ["сосед 2001:db8::/32 сверху", "2001:db9::1"],
    ["IPv4-mapped на публичный адрес", "::ffff:8.8.8.8"],
    ["NAT64 на публичный адрес", "64:ff9b::808:808"],
    ["6to4 на публичный адрес", "2002:808:808::1"],
  ])("разрешён: %s (%s)", (_name, address) => {
    const verdict = classifyAddress(address);
    expect(verdict.allowed).toBe(true);
    if (verdict.allowed) expect(verdict.family).toBe(6);
  });
});

describe("правила адресов: имя хоста", () => {
  it.each([
    "localhost",
    "LOCALHOST",
    "localhost.",
    "app.localhost",
    "a.b.localhost.",
    "printer.local",
    "db.internal",
    "metadata.google.internal",
    "wiki.intranet",
    "router.lan",
    "nas.home",
    "git.corp",
    "host.home.arpa",
    "server.localdomain",
    "intranet",
    "router",
    "",
    ".",
    "a..b.com",
    "-bad-.example.com",
    "exa mple.com",
    "example.com..",
    `${"a".repeat(64)}.example.com`,
    `${"a.".repeat(130)}com`,
  ])("запрещено «%s»", (hostname) => {
    expect(inspectHostname(hostname).kind).toBe("blocked");
  });

  it.each([
    ["example.com", "example.com"],
    ["Example.COM", "example.com"],
    ["example.com.", "example.com"],
    ["sub.domain.example.kz", "sub.domain.example.kz"],
    ["xn--80aswg.xn--p1ai", "xn--80aswg.xn--p1ai"],
    ["my-shop.kz", "my-shop.kz"],
    ["localhost.example.com", "localhost.example.com"],
    ["local.example.com", "local.example.com"],
    ["notlocal", "blocked"],
    ["mylocalhost.com", "mylocalhost.com"],
  ])("имя «%s»", (hostname, expected) => {
    const verdict = inspectHostname(hostname);
    if (expected === "blocked") expect(verdict.kind).toBe("blocked");
    else expect(verdict).toEqual({ kind: "name", name: expected });
  });

  it.each([
    ["127.0.0.1", "127.0.0.1"],
    ["127.0.0.1.", "127.0.0.1"],
    ["8.8.8.8", "8.8.8.8"],
    ["0177.0.0.1", "127.0.0.1"],
    ["0x7f.0.0.1", "127.0.0.1"],
    ["0x7f000001", "127.0.0.1"],
    ["2130706433", "127.0.0.1"],
    ["127.1", "127.0.0.1"],
    ["[::1]", "::1"],
    ["[::ffff:127.0.0.1]", "::ffff:127.0.0.1"],
    ["2606:4700:4700::1111", "2606:4700:4700::1111"],
  ])("адрес в имени хоста «%s» распознаётся как IP", (hostname, address) => {
    expect(inspectHostname(hostname)).toEqual({ kind: "ip", address });
  });

  it.each(["1.2.3.4.5", "999.1.1.1", "example.123", "foo.0x10", "[::zz]", "::g"])(
    "мусор, похожий на адрес, запрещён: «%s»",
    (hostname) => {
      expect(inspectHostname(hostname).kind).toBe("blocked");
    },
  );

  it("после разбора адреса хитрые записи IPv4 уже приведены к обычной и запрещаются", () => {
    const tricky = [
      "http://0177.0.0.1/",
      "http://0x7f.1/",
      "http://2130706433/",
      "http://127.1/",
      "http://0x7f000001/",
      "http://①②⑦.0.0.1/",
      "http://[::ffff:127.0.0.1]/",
      "http://[0:0:0:0:0:ffff:7f00:1]/",
      "http://localhost./",
      "http://LocalHost/",
    ];
    for (const address of tricky) {
      const verdict = inspectHostname(new URL(address).hostname);
      const blocked = verdict.kind === "blocked" || (verdict.kind === "ip" && !classifyAddress(verdict.address).allowed);
      expect(blocked, address).toBe(true);
    }
  });
});
