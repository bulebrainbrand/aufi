import { defineRenderer } from "aufi";

export const SuccessResult = defineRenderer<{ data: string }>(({ data }) => <span>{data}</span>);
