import { defineArrow, defineMachine, defineState } from "aufi";
import { Counter } from "./Counter";

/*
[main] <-> [main]
*/

export const machine = defineMachine({
  initial: { state: "main", value: { count: 0 } },
  states: {
    main: defineState<{ count: number }>({
      io: [
        defineArrow(Counter, ({ newCount }) => ({
          state: "main",
          value: { count: newCount },
        })),
      ],
    }),
  },
});
