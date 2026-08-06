import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Study Assistant",
  description: "Chat with your own lecture notes and slides.",
};

// Font choice deliberately deferred: this is a Sprint 1 scaffold, and
// typography is a real design decision (see frontend-design guidance)
// that belongs to the actual product pass in Sprint 3-4, not a stub page.
// Using next/font/google also requires network access to fonts.googleapis.com
// at build time, which some sandboxed/restricted environments block.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
