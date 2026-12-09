"use client";

// ButtonTabs' example, which can be clicked (Tabs.gallery.tsx).
import { useState } from "react";
import { ButtonTabs } from "./Tabs";

/** Once or Rolling, Rolling chosen to start with, each choice kept. */
export function ButtonTabsExample() {
  const [current, setCurrent] = useState<"once" | "rolling">("rolling");
  return (
    <ButtonTabs
      label="How it goes"
      tabs={[
        { key: "once", label: "Once" },
        { key: "rolling", label: "Rolling" },
      ]}
      current={current}
      onChange={setCurrent}
    />
  );
}
