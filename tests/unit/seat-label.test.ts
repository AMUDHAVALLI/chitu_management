import { describe, expect, it } from "vitest";
import { seatLabels } from "@/lib/seat-label";

describe("seat labels", () => {
  it("uses the holder's member ID, numbering only repeated seats", () => {
    const seats = [
      { id: "s2", seat_number: 2, member_id: "b" },
      { id: "s1", seat_number: 1, member_id: "a" },
      { id: "s3", seat_number: 3, member_id: "a" },
      { id: "s4", seat_number: 4, member_id: null },
    ];
    const labels = seatLabels(seats, [{ id: "a", member_no: 7 }, { id: "b", member_no: 12 }]);
    expect(["s1", "s2", "s3", "s4"].map((id) => labels.get(id))).toEqual(["M007 (1)", "M012", "M007 (2)", "Seat 4"]);
  });
});
