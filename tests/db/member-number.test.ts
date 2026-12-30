import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { signedInUser } from "./helpers";

it("gives every member their own number, which nobody can choose or change", async () => {
  const { client } = await signedInUser("owner");
  const name = `Number ${randomUUID().slice(0, 8)}`;
  const added = await client.from("members").insert([{ name }, { name }]).select("id, member_no");
  expect(added.error).toBeNull();
  const [first, second] = added.data!;
  expect(second.member_no).not.toBe(first.member_no);

  const chosen = await client.from("members").insert({ name, member_no: 1 } as never);
  expect(chosen.error).not.toBeNull();
  const changed = await client.from("members").update({ member_no: 999999 } as never).eq("id", first.id);
  expect(changed.error?.code).toBe("428C9"); // generated columns cannot be written
});
