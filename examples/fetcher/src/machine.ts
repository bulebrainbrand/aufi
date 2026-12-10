import { defineArrow, defineMachine, defineState } from "aufi";
import { fetcher } from "./fetcher";
import { FailedResult } from "./FailedResult";
import { Loading } from "./Loading";
import { Page } from "./Page";
import { SuccessResult } from "./SuccessResult";

/*
| main (child: fetchMachine) |
|                            |
| loading -> success (terminal) |
|        \-> failed (terminal)  |
*/

const fetchMachine = defineMachine({
  initial: { state: "loading", value: { url: "https://example.com" } },
  states: {
    loading: defineState<{ url: string }>({
      out: [Loading],
      io: [
        defineArrow(fetcher, (res) =>
          res.type === "ok"
            ? { state: "success", value: { data: res.value } }
            : { state: "failed", value: { status: res.status } },
        ),
      ],
    }),
    success: defineState<{ data: string }>({
      out: [SuccessResult],
    }),
    failed: defineState<{ status: number }>({
      out: [FailedResult],
    }),
  },
});

export const machine = defineMachine({
  initial: { state: "main", value: { url: "https://example.com" } },
  states: {
    main: defineState<{ url: string }>({
      out: [Page],
      child: fetchMachine,
      childInput: ({ url }) => ({ url }),
      io: [
        defineArrow(fetchMachine, (done) =>
          done.state === "success"
            ? { state: "done", value: { data: done.value.data } }
            : { state: "failed", value: { status: done.value.status } },
        ),
      ],
    }),
    done: defineState<{ data: string }>({
      out: [SuccessResult],
    }),
    failed: defineState<{ status: number }>({
      out: [FailedResult],
    }),
  },
});
