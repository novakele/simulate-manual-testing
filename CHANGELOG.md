# Changelog

## [0.2.1]

- A hidden surprise for the curious, somewhere on the page.
- Clearer README demo.

## [0.2.0]

- **Never sends outside the chosen scope.** A scope is now required, and every
  seed and every mutated copy is checked against it just before it is sent, so
  nothing leaves the scope even if the scope changes during a run. Before, with
  no scope defined, copies went to every host in HTTP History.
- **Copies only your proxied traffic.** Seeds are limited to intercepted
  requests, so a run never copies the requests an earlier run sent and stacks
  payloads on them.
- **Stops when you switch Caido projects**, so a run never carries over.
- **New window layout** following the shared design guide: settings in a panel
  on the left, in groups (Scope, Change, Pace), each choice an Off/On switch;
  the sent requests on the right; a safety reminder, **Clear list** and
  **Start/Stop** in the footer.
- **Pace is Delay and Jitter**: a base wait moved up or down by a random amount,
  instead of a min/max pair.
- **Stop by count, duration or time of day.**
- **Payloads are two lists.** Query, body and path share one list (about 150
  default probes); headers have their own (spoofed addresses, host and URL
  overrides). A payload that starts with `/` goes into a URL-override header,
  the rest into forwarding headers, so a payload lands where it means something.
- **Header defaults rewritten** for header-appropriate values; no more
  traversal or XSS strings in a header.
- Tests for the request mutations, the pace and the stop conditions.

## [0.1.1]

- Build also emits a version-named copy of `plugin_package.zip`.
- README: a toolchain section for the `mise`-based setup.

## [0.1.0]

First version.

- Copies in-scope requests from HTTP History, changes one value to a test
  payload, and sends the copies at irregular intervals. Does not analyse
  responses.
- Injects into query parameters, body parameters (form and JSON), the URL path,
  and headers.
- Safety rails: a minimum interval, a per-run request cap, a seed-pool limit,
  and an automatic stop when no seed is injectable.
- A settings page with a scope picker, target toggles, pace, an editable payload
  list, and a live activity table. Settings are remembered.
