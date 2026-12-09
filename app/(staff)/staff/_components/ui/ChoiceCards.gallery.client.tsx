"use client";

// ChoiceCards' example, which can be clicked (ChoiceCards.gallery.tsx).
import { useState } from "react";
import ChoiceCards from "./ChoiceCards";

/** Two choices, each with what it means, the second picked to start with. */
export function ChoiceCardsExample() {
  const [value, setValue] = useState<"once" | "rolling">("rolling");
  return (
    <ChoiceCards
      label="How it goes"
      options={[
        { value: "once", name: "Once", about: "To everyone the filters find, at one time." },
        { value: "rolling", name: "Rolling", about: "To each person a while after they join." },
      ]}
      value={value}
      onChange={setValue}
    />
  );
}
