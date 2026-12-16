import { parseHTML } from "linkedom";
import { Defuddle } from "defuddle/node";

import { ConvertError } from "@/lib/errors";
import { fetchHtml, parseTargetUrl } from "@/lib/server/fetch-page";

export type ConvertResult = {
  url: string;
  title: string;
  author: string;
  markdown: string;
};

export async function extractMarkdown(html: string, url: string): Promise<Omit<ConvertResult, "url">> {
  const { document } = parseHTML(html);
  // useAsync를 꺼서 defuddle이 제3자 API를 따로 호출하지 않게 한다(서버가 가져오는 주소는 우리가 검사한 주소뿐).
  const result = await Defuddle(document as unknown as Document, url, { markdown: true, useAsync: false });
  const markdown = (result.content ?? "").trim();
  if (!markdown) throw new ConvertError("empty_content");
  return {
    title: (result.title ?? "").trim(),
    author: (result.author ?? "").trim(),
    markdown,
  };
}

export async function convertUrl(input: unknown): Promise<ConvertResult> {
  const target = parseTargetUrl(input);
  const { html, finalUrl } = await fetchHtml(target);
  const extracted = await extractMarkdown(html, finalUrl.href);
  return { url: target.href, ...extracted };
}
