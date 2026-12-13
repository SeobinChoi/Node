import { Suspense } from "react";
import { FlowShell } from "@/components/project/flow/FlowShell";
import type { Metadata } from "next";
import { OpsRadarDemoClient } from "@/components/project/ops-radar/OpsRadarDemoClient";

export const metadata: Metadata = {
  title: "Ops Radar Demo | Node",
  description:
    "Public sample-data operations radar demo for Node military-academic report evidence.",
};

export default function OpsRadarDemoPage() {
  return <Suspense fallback={<p>업무 화면 준비 중</p>}><FlowShell step={2}><OpsRadarDemoClient /></FlowShell></Suspense>;
}
