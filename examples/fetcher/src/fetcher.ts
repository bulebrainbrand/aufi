import { defineIO } from "aufi";

export type FetchResult = { type: "ok"; value: string } | { type: "err"; status: number };

export const fetcher = defineIO<FetchResult>(async ({ signal }) => {
  try {
    const res = await fetch("https://example.com", { signal });
    if (res.ok) return { type: "ok", value: await res.text() };
    return { type: "err", status: res.status };
  } catch {
    return { type: "err", status: 0 };
  }
});
