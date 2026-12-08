import "client-only";

// Each a module function so component tests can replace it: a test that
// really navigated would take the test page away with it.

/** Sends the browser to `url`, as a full page load. */
export function navigate(url: string): void {
  window.location.href = url;
}

/** Opens `url` in a new window or tab, with no way back to this page from it. */
export function openInNewWindow(url: string): void {
  window.open(url, "_blank", "noopener");
}
