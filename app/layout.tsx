import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Nirmaanco Video Studio — Cartoon shorts from one question",
  description:
    "Ask one question, get a 5-beat cartoon script, pick a theme, render a 1080×1920 MP4. Bring your own Claude API key — nothing to install.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-paper text-ink font-sans antialiased">
        <header className="border-b-2 border-ink">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="text-2xl font-black tracking-tight">
                NIRMAANCO
              </span>
              <span className="rounded-full bg-ember px-2 py-0.5 text-xs font-bold text-white">
                VIDEO STUDIO
              </span>
            </Link>
            <nav className="flex items-center gap-5 text-sm font-semibold">
              <Link href="/" className="hover:text-ember">Studio</Link>
              <Link href="/pricing" className="hover:text-ember">Pricing</Link>
              <a
                href="https://github.com/kaprafoods-sketch/nirmaanco-video-studio"
                target="_blank"
                rel="noreferrer"
                className="hover:text-ember"
              >
                GitHub
              </a>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>
        <footer className="border-t border-ink/15 py-6 text-center text-sm text-ink/60">
          Nirmaanco Video Studio · One question → 5-beat script → theme →
          MP4 · No audio baked in — add trending audio in your app.
        </footer>
      </body>
    </html>
  );
}
