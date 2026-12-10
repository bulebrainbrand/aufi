import { defineRenderer } from "aufi";

export const Counter = defineRenderer<{ count: number }, { newCount: number }>(
  ({ count }, input) => <span onClick={() => input({ newCount: count + 1 })}>{count}</span>,
);
