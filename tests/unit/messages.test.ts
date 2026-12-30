import { describe, expect, it } from "vitest";
import { dueLines, fillTemplate, upiLink, whatsappLink } from "@/lib/messages";

const bill = { group_name: "2 lakh", seat_number: 3, member_id: "a", member_name: "Asha", balance_paise: 750000 };

describe("reminder message", () => {
  it("adds up a seat's months and names the seats paid for others", () => {
    const text = dueLines(
      [bill, { ...bill, balance_paise: 250 }, { ...bill, seat_number: 4, member_id: "b", member_name: "Bala" }],
      "a",
      (b) => `Seat ${b.seat_number}`,
    );
    expect(text).toBe("2 lakh, Seat 3: ₹7,502.50\n2 lakh, Seat 4 (Bala): ₹7,500");
  });

  it("fills the template once, even if a name looks like a placeholder", () => {
    const text = fillTemplate("Hi {name}: {total} {unknown}", { name: "{total}", total: "₹5", details: "", link: "" });
    expect(text).toBe("Hi {total}: ₹5 {unknown}");
  });

  it("makes a click-to-send link for an Indian number", () => {
    expect(whatsappLink("9000000000", "a b\n&")).toBe("https://wa.me/919000000000?text=a%20b%0A%26");
  });
});

describe("UPI link", () => {
  it("carries the exact amount", () => {
    expect(upiLink("shop@bank", "My Chits", 249705, "Chit dues")).toBe(
      "upi://pay?pa=shop@bank&pn=My%20Chits&am=2497.05&cu=INR&tn=Chit%20dues",
    );
  });

  it("cannot be bent by characters in a name", () => {
    expect(upiLink("a@b", "X&am=1", 100, "n")).toContain("pn=X%26am%3D1&am=1.00");
  });
});
