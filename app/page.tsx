import { Converter } from "@/components/converter";
import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-4">
        <span className="font-heading text-lg font-semibold tracking-tight">URL to Markdown</span>
        <ThemeToggle />
      </header>
      <Converter />
    </>
  );
}
