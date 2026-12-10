import { defineRenderer } from "aufi";

export const Loading = defineRenderer<{ url: string }>(({ url }) => <span>loading {url}...</span>);
