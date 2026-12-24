"use client";

import dynamic from "next/dynamic";

const Dropboard = dynamic(() => import("./dropboard"), {
  ssr: false,
  loading: () => (
    <main className="workspace" aria-busy="true">
      <h1>Dropboard</h1>
      <p role="status">Loading…</p>
    </main>
  ),
});

export default function Page() {
  return <Dropboard />;
}
