import { Suspense } from "react";
import { FlowShell } from "@/components/project/flow/FlowShell";
import type { Metadata } from "next";
import { PublicServiceDemoClient } from "@/components/project/PublicServiceDemoClient";

export const metadata: Metadata = {
  title: "Admin Doc Demo | Node",
  description:
    "Public sample-data administrative document drafting demo for Node military-academic report evidence.",
};

export default function AdminDocDemoPage() {
  return <Suspense fallback={<p>업무 화면 준비 중</p>}><FlowShell step={3}><PublicServiceDemoClient variant="adminDoc" /></FlowShell></Suspense>;
}
