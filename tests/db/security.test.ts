/**
 * Reads the database's own catalogue, so that a table or function added later
 * cannot be left open by forgetting to write a test for it.
 */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signedInUser } from "./helpers";

const url = process.env.DATABASE_URL ?? "";
if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
  throw new Error("Set DATABASE_URL to the local database (see .env.example).");
}
const db = new pg.Client({ connectionString: url });
beforeAll(() => db.connect());
afterAll(() => db.end());

const names = async (sql: string) => (await db.query(sql)).rows.map((r) => r.name as string);

const RELATIONS = `select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'`;

describe("every table and function", () => {
  it("has Row Level Security on every table", async () => {
    expect(await names(`${RELATIONS} and c.relkind = 'r' and not c.relrowsecurity`)).toEqual([]);
  });

  it("applies the caller's own access rules to every view", async () => {
    expect(
      await names(`${RELATIONS} and c.relkind = 'v'
        and not coalesce(c.reloptions @> array['security_invoker=true'], false)`),
    ).toEqual([]);
  });

  it("gives someone who is not signed in no table or view at all", async () => {
    expect(
      await names(`${RELATIONS} and c.relkind in ('r', 'v', 'm')
        and has_table_privilege('anon', c.oid, 'select, insert, update, delete')`),
    ).toEqual([]);
  });

  it("lets someone who is not signed in call only the bill page", async () => {
    expect(
      await names(`select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`),
    ).toEqual(["bill_page"]);
  });

  it("fixes the search path of every function that runs with the owner's rights", async () => {
    expect(
      await names(`select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname in ('public', 'private') and p.prosecdef
        and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`),
    ).toEqual([]);
  });

  it("lets no signed-in user write money records directly", async () => {
    expect(
      await names(`${RELATIONS} and c.relname in ('months', 'bills', 'receipts', 'payments', 'payouts', 'change_log')
        and has_table_privilege('authenticated', c.oid, 'insert, update, delete')`),
    ).toEqual([]);
  });
});

describe("backup export", () => {
  it("is for the owner only", async () => {
    const collector = (await signedInUser("collector")).client;
    expect((await collector.rpc("export_backup")).error?.message).toBe("OWNER_ONLY");
    const owner = (await signedInUser("owner")).client;
    const { data } = await owner.rpc("export_backup");
    expect(Object.keys((data as { tables: object }).tables)).toHaveLength(13);
  });

  it("lists every table", async () => {
    const all = await names(`${RELATIONS} and c.relkind = 'r'`);
    const owner = (await signedInUser("owner")).client;
    const { data } = await owner.rpc("export_backup");
    expect(Object.keys((data as { tables: object }).tables).sort()).toEqual(all.sort());
  });
});
