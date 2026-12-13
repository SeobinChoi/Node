import { Suspense } from "react";
import { FlowShell } from "@/components/project/flow/FlowShell";
import type { Metadata } from "next";
import { MilitaryAIDemoClient } from "@/components/project/MilitaryAIDemoClient";

export const metadata: Metadata = {
  title: "Military AI Demo | Node",
  description: "Public interactive demo for Node military AI workflows using non-sensitive sample data.",
};

export default function MilitaryAIDemoPage() {
  return <Suspense fallback={<p>업무 화면 준비 중</p>}><FlowShell step={0}><MilitaryAIDemoClient /></FlowShell></Suspense>;
}
