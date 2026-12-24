import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Card Magic Training Suite", template: "%s · Card Magic Training Suite" },
  description: "Train Butterfly marked cards, the Mnemonica stack and ACAAN calculations.",
  robots: { index: false },
};
export const viewport: Viewport = { themeColor: "#0c1311", width: "device-width", initialScale: 1 };

/** Applies the saved theme, language and motion preference before first paint. */
const boot = `try{var d=document.documentElement,p=JSON.parse(localStorage.getItem("cmts:ui")||"{}");
if(p.theme)d.dataset.theme=p.theme;if(p.lang)d.lang=p.lang;if(p.motion===false)d.dataset.motion="off"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
      </head>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
