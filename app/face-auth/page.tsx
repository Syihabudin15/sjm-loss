"use client";

import dynamic from "next/dynamic";

const FaceAuthLayout = dynamic(() => import("@/components/FaceAuthLayout"), {
  ssr: false,
});

export default function FaceAuthPage() {
  return <FaceAuthLayout />;
}
