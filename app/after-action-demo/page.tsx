import { Suspense } from "react";
import { FlowShell } from "@/components/project/flow/FlowShell";
import type { Metadata } from "next";
import { PublicServiceDemoClient } from "@/components/project/PublicServiceDemoClient";

export const metadata: Metadata = {
  title: "After Action Demo | Node",
  description:
    "Public sample-data AAR and weekly report rollup demo for Node military-academic report evidence.",
};

export default function AfterActionDemoPage() {
  return <Suspense fallback={<p>업무 화면 준비 중</p>}><FlowShell step={1}><PublicServiceDemoClient variant="afterAction" /></FlowShell></Suspense>;
}
