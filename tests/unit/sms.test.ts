import { createDecipheriv, pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { encrypt } from "@/lib/sms/gateway";
import { dueRound } from "@/lib/sms/schedule";

describe("when reminders go out", () => {
  const at = (iso: string) => dueRound(new Date(`${iso}+05:30`));

  it("sends on the 30th at 9 AM and 8 PM India time", () => {
    expect(at("2027-01-30T09:00:00")).toEqual({
      date: "2027-01-30",
      slot: "morning",
      validUntil: "2027-01-30T13:30:00.000Z",
    });
    expect(at("2027-01-30T20:00:00")?.slot).toBe("evening");
  });

  it("uses the last day of February", () => {
    expect(at("2027-02-28T09:00:00")?.date).toBe("2027-02-28");
    expect(at("2028-02-29T09:00:00")?.date).toBe("2028-02-29");
    expect(at("2028-02-28T09:00:00")).toBeNull();
  });

  it("sends nothing on other days or hours", () => {
    for (const time of ["2027-01-29T09:00:00", "2027-01-31T09:00:00", "2027-01-30T08:59:00", "2027-01-30T14:00:00"]) {
      expect(at(time), time).toBeNull();
    }
  });
});

describe("encryption for the phone", () => {
  it("can be read back with the passphrase", () => {
    const [, algorithm, iterations, salt, data] = encrypt("+919000000000", "a test passphrase").split("$");
    expect(algorithm).toBe("aes-256-cbc/pbkdf2-sha1");
    const iv = Buffer.from(salt, "base64");
    const key = pbkdf2Sync("a test passphrase", iv, Number(iterations.slice(2)), 32, "sha1");
    const decipher = createDecipheriv("aes-256-cbc", key, iv);
    const text = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
    expect(text).toBe("+919000000000");
  });
});
