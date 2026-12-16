"use client";

import { Loader2Icon, XIcon } from "lucide-react";
import { useRef, useState } from "react";

import { CUSTOM_PROMPT, ExportBar } from "@/components/export-bar";
import { MarkdownView } from "@/components/markdown-view";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  LLM_SERVICES,
  buildExportText,
  buildFilename,
  buildLlmLaunch,
  buildLlmText,
  type Conversion,
  type LlmService,
} from "@/lib/export";

type Status = { kind: "info" | "error"; text: string } | null;

export function Converter() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Conversion | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");
  const [status, setStatus] = useState<Status>(null);
  const requestId = useRef(0);

  const exportText = result ? buildExportText(result) : "";
  const prompt = selected === CUSTOM_PROMPT ? customPrompt : (selected ?? "");

  async function convert(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const res = await fetch("/api/convert", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json().catch(() => null);
      if (id !== requestId.current) return;
      if (!res.ok || !data) {
        setResult(null);
        setError(data?.error ?? "변환하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.");
      } else {
        setResult(data as Conversion);
      }
    } catch {
      if (id !== requestId.current) return;
      setResult(null);
      setError("서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  function clear() {
    requestId.current++; // 진행 중이던 요청의 응답은 버린다
    setUrl("");
    setLoading(false);
    setError(null);
    setResult(null);
    setSelected(null);
    setCustomPrompt("");
    setStatus(null);
  }

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  async function copy() {
    const ok = await copyText(exportText);
    setStatus(ok ? { kind: "info", text: "복사했습니다." } : { kind: "error", text: "복사하지 못했습니다. 브라우저의 클립보드 권한을 확인해 주세요." });
  }

  function download() {
    if (!result) return;
    const blob = new Blob([exportText], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = buildFilename(result.title, result.url);
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
    setStatus({ kind: "info", text: `${a.download} 파일을 내려받았습니다.` });
  }

  async function openLlm(service: LlmService) {
    const launch = buildLlmLaunch(service, buildLlmText(prompt, exportText));
    if (launch.mode === "query") {
      window.open(launch.url, "_blank", "noopener,noreferrer");
      setStatus(null);
      return;
    }
    // 클릭 직후에 창을 열어야 팝업 차단을 피한다. 복사는 같은 클릭 안에서 시작한다.
    const copied = copyText(launch.text);
    window.open(launch.url, "_blank", "noopener,noreferrer");
    setStatus(
      (await copied)
        ? { kind: "info", text: `클립보드에 복사했습니다. ${LLM_SERVICES[service].label} 대화창에 붙여넣으세요.` }
        : { kind: "error", text: "글이 길어 클립보드로 전달해야 하는데 복사하지 못했습니다. 복사하기 버튼으로 직접 복사해 주세요." }
    );
  }

  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-6 pb-72 sm:pb-64">
        <form onSubmit={convert} className="flex flex-col gap-2 sm:flex-row" aria-busy={loading}>
          <Input
            type="text"
            inputMode="url"
            aria-label="변환할 페이지 주소"
            placeholder="https://example.com/article"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="h-10 sm:flex-1"
          />
          <div className="flex gap-2">
            <Button type="submit" size="lg" disabled={loading || !url.trim()} className="flex-1 sm:flex-none">
              {loading && <Loader2Icon className="animate-spin" data-icon="inline-start" />}
              {loading ? "변환 중…" : "변환"}
            </Button>
            <Button type="button" variant="outline" size="lg" onClick={clear}>
              <XIcon data-icon="inline-start" />
              지우기
            </Button>
          </div>
        </form>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>변환하지 못했습니다</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {loading && (
          <div className="flex flex-col gap-3" role="status" aria-label="변환 중">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        )}

        {!loading && result && (
          <article className="flex flex-col gap-4" data-testid="result">
            <header className="flex flex-col gap-1 border-b pb-4">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
                {result.title || new URL(result.url).hostname}
              </h1>
              {result.author && <p className="text-sm text-muted-foreground">저자 {result.author}</p>}
            </header>
            <MarkdownView markdown={result.markdown} />
          </article>
        )}

        {!loading && !result && !error && (
          <p className="py-12 text-center text-muted-foreground">
            페이지 주소를 붙여넣고 변환하면 본문이 Markdown으로 여기에 나타납니다.
          </p>
        )}
      </main>

      <ExportBar
        disabled={!result || loading}
        selected={selected}
        customPrompt={customPrompt}
        status={status}
        onSelect={setSelected}
        onCustomPromptChange={setCustomPrompt}
        onCopy={copy}
        onDownload={download}
        onOpenLlm={openLlm}
      />
    </>
  );
}
