import { tolerateMovedNodes } from "@/lib/moved-nodes.client";

// Runs in the browser before the site's own code (Next's instrumentation-client).
tolerateMovedNodes();
