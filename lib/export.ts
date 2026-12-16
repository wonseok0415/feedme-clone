export type Conversion = { url: string; title: string; author: string; markdown: string };

export const PRESETS = ["요약해줘", "한국어로 번역해줘", "쉽게 설명해줘"] as const;

/**
 * `?q=`로 실어 보낼 수 있는 URL 전체 길이(인코딩 후) 한도.
 * ChatGPT·Claude의 실제 허용 길이는 로그인이 필요해 실측하지 못했으므로 보수적으로 낮게 잡았다.
 * 실측하면 이 값만 바꾼다.
 */
export const LLM_URL_MAX_LENGTH = 4000;

export const LLM_SERVICES = {
  chatgpt: { label: "ChatGPT", base: "https://chatgpt.com/" },
  claude: { label: "Claude", base: "https://claude.ai/new" },
} as const;
export type LlmService = keyof typeof LLM_SERVICES;

/** 머리말(제목, 저자, 원본 URL) 뒤에 빈 줄을 두고 본문을 잇는다. 모르는 값의 줄은 생략한다. */
export function buildExportText({ title, author, url, markdown }: Conversion): string {
  const header = [title && `# ${title}`, author && `저자: ${author}`, url && `원본: ${url}`].filter(Boolean);
  return header.length ? `${header.join("\n")}\n\n${markdown}` : markdown;
}

/** 프롬프트가 있으면 프롬프트, 빈 줄 둘, 내보내기 텍스트 순서로 합친다. */
export function buildLlmText(prompt: string, exportText: string): string {
  const p = prompt.trim();
  return p ? `${p}\n\n\n${exportText}` : exportText;
}

export type LlmLaunch =
  | { mode: "query"; url: string }
  | { mode: "clipboard"; url: string; text: string };

/** 한도 안이면 `?q=` 링크, 넘으면 쿼리 없이 새 대화를 열고 전체 텍스트를 클립보드에 넣게 한다. 본문은 자르지 않는다. */
export function buildLlmLaunch(service: LlmService, text: string, maxLength = LLM_URL_MAX_LENGTH): LlmLaunch {
  const base = LLM_SERVICES[service].base;
  const url = `${base}?q=${encodeURIComponent(text)}`;
  if (url.length <= maxLength) return { mode: "query", url };
  return { mode: "clipboard", url: base, text };
}

/** 페이지 제목으로 파일명을 만든다. 제목이 없으면 호스트 이름을 쓴다. */
export function buildFilename(title: string, url: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim()
    .replace(/[. ]+$/, "");
  let base = cleaned;
  if (!base) {
    try {
      base = new URL(url).hostname;
    } catch {
      base = "page";
    }
  }
  return `${base}.md`;
}
