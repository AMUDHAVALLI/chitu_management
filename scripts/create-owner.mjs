// Creates the first owner account from OWNER_EMAIL, OWNER_PASSWORD, OWNER_NAME.
import { adminClient, createUser, env } from "./lib.mjs";

await createUser(adminClient(), {
  email: env("OWNER_EMAIL"),
  password: env("OWNER_PASSWORD"),
  name: env("OWNER_NAME"),
  role: "owner",
});
console.log(`Owner created: ${env("OWNER_EMAIL")}`);
