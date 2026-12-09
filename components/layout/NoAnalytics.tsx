"use client";

import { useEffect } from "react";

export default function NoAnalytics() {
  useEffect(() => {
    document.body.setAttribute("data-no-analytics", "");
    // Moving within the site to a page with analytics keeps the body, so the
    // mark goes with this page, and the cookie banner works there.
    return () => document.body.removeAttribute("data-no-analytics");
  }, []);
  return null;
}
