"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Monitor, Moon, Sun } from "lucide-react";

type Theme = "light" | "dark" | "system";

function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

export function ThemeToggle({ inline = false }: { inline?: boolean }) {
  const [theme, setTheme] = useState<Theme>("system");
  const [mounted, setMounted] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const saved = window.localStorage.getItem("ragview-theme") as Theme | null;
    const next = saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
    applyTheme(next);
    queueMicrotask(() => {
      setTheme(next);
      setMounted(true);
    });

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => {
      const current = window.localStorage.getItem("ragview-theme") as Theme | null;
      if (!current || current === "system") applyTheme("system");
    };
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  function changeTheme(next: Theme) {
    setTheme(next);
    window.localStorage.setItem("ragview-theme", next);
    applyTheme(next);
  }

  if (!mounted || (!inline && pathname.startsWith("/documents/"))) return null;

  const options = [
    { value: "light" as const, label: "Light", icon: Sun },
    { value: "dark" as const, label: "Dark", icon: Moon },
    { value: "system" as const, label: "System", icon: Monitor },
  ];

  return (
    <div
      className={
        inline
          ? "flex rounded-full border border-neutral-200/80 bg-white/90 p-1 dark:border-neutral-700 dark:bg-neutral-900/90"
          : "fixed bottom-4 left-4 z-50 flex rounded-full border border-neutral-200/80 bg-white/90 p-1 shadow-lg shadow-neutral-900/10 backdrop-blur dark:border-neutral-700 dark:bg-neutral-900/90"
      }
      aria-label="Theme"
    >
      {options.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => changeTheme(value)}
          aria-label={`${label} theme`}
          title={`${label} theme`}
          className={`flex size-8 items-center justify-center rounded-full transition ${
            theme === value
              ? "bg-neutral-900 text-white shadow-sm hover:bg-neutral-700 active:bg-neutral-700 dark:hover:bg-neutral-700 dark:active:bg-neutral-700"
              : "text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 active:bg-neutral-200 active:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white dark:active:bg-neutral-700 dark:active:text-white"
          }`}
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </div>
  );
}
