import { defineRenderer } from "aufi";

export const FailedResult = defineRenderer<{ status: number }>(({ status }) => (
  <span>{`failed ${status}`}</span>
));
