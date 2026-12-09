"use client";

import { Suspense } from "react";
import { usePathname } from "next/navigation";

import Sidebar from "@/components/layout/Sidebar";
import SidebarProvider from "@/components/layout/SidebarProvider";
import Topbar from "@/components/layout/Topbar";

export default function AppLayoutContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (pathname === "/reports/playback") {
    return <>{children}</>;
  }

  return (
    <SidebarProvider>
      <div className="flex h-screen overflow-hidden bg-[#F2EDF3]">
        <Sidebar />

        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<div className="h-16 bg-white" />}>
            <Topbar />
          </Suspense>

          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}