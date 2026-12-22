import { expect, test } from "vitest";
import { isNetworkError } from "./network-error";

test("reconnaît les pannes réseau des navigateurs et du proxy", () => {
  for (const m of [
    "Failed to fetch",
    "NetworkError when attempting to fetch resource.",
    "Load failed",
    "An unexpected response was received from the server.",
  ])
    expect(isNetworkError(new TypeError(m))).toBe(true);
});

test("laisse remonter le reste : redirection, nouvelle version, bug", () => {
  for (const e of [
    new Error("NEXT_REDIRECT"),
    new Error('Server Action "abc" was not found on the server.'),
    new TypeError("Cannot read properties of undefined"),
    null,
  ])
    expect(isNetworkError(e)).toBe(false);
});
