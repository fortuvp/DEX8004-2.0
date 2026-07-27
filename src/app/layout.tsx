import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist_Mono, Inter, Sora } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { Web3Provider } from "@/components/web3/web3-provider";
import { Navbar } from "@/components/navbar";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppFooter } from "@/components/app-footer";

const appSans = Inter({
  variable: "--font-app-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const agentReputationSans = Sora({
  variable: "--font-agent-reputation",
  subsets: ["latin"],
  weight: ["500", "600"],
});

const agentDisplay = Bricolage_Grotesque({
  variable: "--font-agent-display",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "Agent Reputation by Kleros | Verifiable Trust for AI Agents",
    template: "%s · Agent Reputation by Kleros",
  },
  description:
    "Agent Reputation by Kleros helps platforms discover, collateralize, and evaluate ERC-8004 agents through open registries.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <meta name="llms" content="/llms.txt" />
        <link rel="alternate" type="text/markdown" href="/llms.txt" title="Agent Reputation by Kleros LLM index" />
        <link rel="alternate" type="text/markdown" href="/llms-full.txt" title="Agent Reputation by Kleros complete agent guide" />
        <link rel="agent-skill" type="text/markdown" href="/SKILL.md" title="Agent Reputation by Kleros agent skill" />
      </head>
      <body
        className={`${appSans.variable} ${geistMono.variable} ${agentReputationSans.variable} ${agentDisplay.variable} antialiased`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          forcedTheme="dark"
          disableTransitionOnChange
        >
          <Web3Provider>
            <TooltipProvider>
              <a
                href="#main-content"
                className="fixed left-4 top-3 z-[100] -translate-y-20 rounded-lg bg-cyan-100 px-4 py-2 text-sm font-semibold text-slate-950 shadow-xl transition focus:translate-y-0 focus:outline-none focus:ring-2 focus:ring-cyan-300"
              >
                Skip to content
              </a>
              <Navbar />
              <main id="main-content" className="min-h-[calc(100vh-3.5rem)] overflow-x-hidden">
                {children}
              </main>
              <AppFooter />
              <Toaster />
            </TooltipProvider>
          </Web3Provider>
        </ThemeProvider>
      </body>
    </html>
  );
}
