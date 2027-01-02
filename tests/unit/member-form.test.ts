import { describe, expect, it } from "vitest";
import { memberSchema } from "@/lib/validation/schemas";

const member = { name: "Asha", introducedBy: "", notes: "" };

describe("member form", () => {
  it("requires a 10 digit mobile number", () => {
    for (const phone of ["", "   ", "12345", "1234567890"]) {
      expect(memberSchema.safeParse({ ...member, phone }).success, phone).toBe(false);
    }
    expect(memberSchema.parse({ ...member, phone: "90000 00000" }).phone).toBe("9000000000");
  });
});
