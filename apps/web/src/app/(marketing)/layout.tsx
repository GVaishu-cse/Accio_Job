import React from "react";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileBottomNav, SiteHeader } from "@/components/navigation/site-header";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main-content" className="flex-1 pb-20 md:pb-0">
        {children}
      </main>
      <SiteFooter />
      <MobileBottomNav />
    </div>
  );
}
