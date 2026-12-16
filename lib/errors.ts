export type ConvertErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "fetch_failed"
  | "http_error"
  | "timeout"
  | "not_html"
  | "too_large"
  | "empty_content";

const MESSAGES: Record<ConvertErrorCode, string> = {
  invalid_url: "주소 형식이 올바르지 않습니다. http:// 또는 https://로 시작하는 주소를 입력해 주세요.",
  blocked_address: "이 주소로는 접속할 수 없습니다. 공개된 웹 페이지 주소를 입력해 주세요.",
  fetch_failed: "페이지에 접속하지 못했습니다. 주소를 확인하거나 잠시 뒤에 다시 시도해 주세요.",
  http_error: "페이지가 오류 응답을 보냈습니다. 주소를 확인하거나 로그인이 필요한 페이지인지 확인해 주세요.",
  timeout: "페이지를 가져오는 데 시간이 너무 오래 걸렸습니다. 잠시 뒤에 다시 시도해 주세요.",
  not_html: "HTML 페이지가 아닙니다. 웹 페이지 주소만 변환할 수 있습니다.",
  too_large: "페이지가 너무 커서 가져오지 못했습니다.",
  empty_content:
    "본문을 찾지 못했습니다. 스크립트로 그려지는 페이지나 로그인이 필요한 페이지는 변환할 수 없습니다.",
};

export class ConvertError extends Error {
  readonly code: ConvertErrorCode;

  constructor(code: ConvertErrorCode, detail?: string) {
    super(detail ?? MESSAGES[code]);
    this.name = "ConvertError";
    this.code = code;
  }

  get userMessage(): string {
    return MESSAGES[this.code];
  }
}

export function messageFor(code: ConvertErrorCode): string {
  return MESSAGES[code];
}
