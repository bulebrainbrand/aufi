import { defineIO } from "aufi";

export type FetchResult = { type: "ok"; value: string } | { type: "err"; status: number };

export type FetchValue = { url: string };

export const fetcher = defineIO<FetchValue, FetchResult>(async ({ signal, value }) => {
  try {
    const res = await fetch(value.url, { signal });
    if (res.ok) return { type: "ok", value: await res.text() };
    return { type: "err", status: res.status };
  } catch {
    return { type: "err", status: 0 };
  }
});
