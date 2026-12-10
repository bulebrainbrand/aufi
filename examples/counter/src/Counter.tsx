import { defineRenderer } from "aufi";

export const Counter = defineRenderer<{ count: number }>(({ count }, input) => (
  <span onClick={() => input()}>{count}</span>
));
