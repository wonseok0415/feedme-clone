import { describe, expect, test } from "vitest";

import { extractMarkdown } from "@/lib/server/convert";

const article = `<!doctype html><html lang="ko"><head><title>테스트 글 - 사이트</title>
<meta name="author" content="홍길동"><meta property="og:title" content="테스트 글"></head>
<body><nav><a href="/">홈</a><a href="/about">소개</a></nav>
<article><h1>테스트 글</h1><p>안녕하세요. 이것은 한국어 본문입니다. 충분히 긴 문단이 필요하므로 문장을 여러 개 이어 씁니다. 한국어 위키백과도 이런 식으로 변환됩니다.</p>
<h2>목록</h2><ul><li>첫째</li><li>둘째</li></ul>
<p>링크는 <a href="https://example.com/x">여기</a>에 있습니다. 두 번째 문단도 충분히 길게 써서 본문으로 인식되도록 합니다. 가나다라마바사.</p>
<pre><code>const a = 1;</code></pre></article></body></html>`;

describe("extractMarkdown", () => {
  test("제목, 저자, 한국어 본문 Markdown을 뽑는다", async () => {
    const r = await extractMarkdown(article, "https://example.com/post");
    expect(r.title).toContain("테스트 글");
    expect(r.author).toBe("홍길동");
    expect(r.markdown).toContain("한국어 본문입니다");
    expect(r.markdown).toContain("- 첫째");
    expect(r.markdown).toContain("[여기](https://example.com/x)");
    expect(r.markdown).toContain("const a = 1;");
  });

  test("본문이 없으면 empty_content", async () => {
    await expect(
      extractMarkdown("<html><head><title>x</title></head><body><div id=app></div><script>1</script></body></html>", "https://example.com/")
    ).rejects.toMatchObject({ code: "empty_content" });
  });
});
