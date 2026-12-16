"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  // 서버 렌더링 때는 테마를 알 수 없으므로 라벨은 고정하고, 아이콘은 CSS(dark:)로만 바꾼다.
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label="라이트·다크 모드 전환"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <SunIcon className="hidden dark:block" />
      <MoonIcon className="dark:hidden" />
    </Button>
  );
}
