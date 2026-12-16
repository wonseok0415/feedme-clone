"use client";

import { ClipboardCopyIcon, DownloadIcon, ExternalLinkIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { LLM_SERVICES, PRESETS, type LlmService } from "@/lib/export";

export const CUSTOM_PROMPT = "custom";

type Props = {
  disabled: boolean;
  /** 선택한 칩: 프리셋 문장, CUSTOM_PROMPT, 또는 선택 안 함(null) */
  selected: string | null;
  customPrompt: string;
  status: { kind: "info" | "error"; text: string } | null;
  onSelect: (value: string | null) => void;
  onCustomPromptChange: (value: string) => void;
  onCopy: () => void;
  onDownload: () => void;
  onOpenLlm: (service: LlmService) => void;
};

export function ExportBar({
  disabled,
  selected,
  customPrompt,
  status,
  onSelect,
  onCustomPromptChange,
  onCopy,
  onDownload,
  onOpenLlm,
}: Props) {
  return (
    <section
      aria-label="내보내기"
      data-testid="export-bar"
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="shrink-0 text-sm font-medium text-muted-foreground">프롬프트</span>
          <div className="min-w-0 flex-1 overflow-x-auto" data-testid="prompt-chips">
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={1}
              className="w-max flex-nowrap"
              aria-label="프롬프트 선택"
              disabled={disabled}
              value={selected ? [selected] : []}
              onValueChange={(values: string[]) => onSelect(values[0] ?? null)}
            >
              {PRESETS.map((preset) => (
                <ToggleGroupItem key={preset} value={preset} className="shrink-0">
                  {preset}
                </ToggleGroupItem>
              ))}
              <ToggleGroupItem value={CUSTOM_PROMPT} className="shrink-0">
                직접 입력
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        </div>

        {selected === CUSTOM_PROMPT && (
          <Textarea
            aria-label="직접 입력한 프롬프트"
            placeholder="LLM에게 시킬 내용을 입력하세요. 이번 한 번만 쓰이고 저장되지 않습니다."
            rows={2}
            value={customPrompt}
            disabled={disabled}
            onChange={(e) => onCustomPromptChange(e.target.value)}
          />
        )}

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-between">
          <div className="contents sm:flex sm:gap-2">
            <Button variant="outline" disabled={disabled} onClick={onCopy}>
              <ClipboardCopyIcon data-icon="inline-start" />
              복사하기
            </Button>
            <Button variant="outline" disabled={disabled} onClick={onDownload}>
              <DownloadIcon data-icon="inline-start" />
              .md
            </Button>
          </div>
          <div className="contents sm:flex sm:gap-2">
            {(Object.keys(LLM_SERVICES) as LlmService[]).map((service) => (
              <Button key={service} disabled={disabled} onClick={() => onOpenLlm(service)}>
                {LLM_SERVICES[service].label}로 열기
                <ExternalLinkIcon data-icon="inline-end" />
              </Button>
            ))}
          </div>
        </div>

        <p
          role="status"
          aria-live="polite"
          className={status?.kind === "error" ? "text-sm text-destructive" : "text-sm text-foreground"}
        >
          {status?.text}
        </p>
        <p className="hidden text-xs text-muted-foreground sm:block">
          프롬프트는 ChatGPT·Claude로 열 때만 붙습니다
        </p>
      </div>
    </section>
  );
}
