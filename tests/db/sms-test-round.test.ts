// TEMPORARY, goes with src/lib/sms/test-round.ts.
import { expect, it } from "vitest";
import { testRound } from "@/lib/sms/test-round";
import { admin } from "./helpers";

it("the test round does nothing on any other day", async () => {
  const config = { url: "http://127.0.0.1:1", username: "u", password: "p", passphrase: "x" };
  for (const time of ["2027-01-02T09:00:00+05:30", "2027-01-04T09:00:00+05:30", "2028-01-03T09:00:00+05:30"]) {
    expect(await testRound(admin, config, new Date(time))).toBeNull();
  }
});
