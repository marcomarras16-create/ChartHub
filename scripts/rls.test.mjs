import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

test("Migrazione ChartHub · isolamento RLS su PostgreSQL effimero", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const a = crypto.randomUUID(),
    b = crypto.randomUUID();
  // Supabase imposta il subject dopo aver verificato il JWT in PostgREST.
  await db.exec(`create role anon nologin; create role authenticated nologin;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values ('${a}'), ('${b}');
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;`);
  await db.exec(
    readFileSync("supabase/migrations/202612290001_chart_state.sql", "utf8"),
  );
  const login = (id) =>
    db.exec(
      `reset role; set role authenticated; set request.jwt.claim.sub='${id}'`,
    );
  const payload = `'{"data":{},"deleted":[]}'`;
  const insert = (id) =>
    `insert into chart_state(owner,payload) values ('${id}',${payload})`;
  const list = async () =>
    (await db.query("select owner from chart_state")).rows;
  await login(a);
  await assert.rejects(db.exec(insert(b)), /row-level security/);
  await db.exec(insert(a));
  await assert.rejects(db.exec(insert(a)), /duplicate key/);
  await assert.rejects(
    db.exec("update chart_state set revision=3"),
    /Revisione/,
  );
  const change =
    "update chart_state set revision=2 where revision=1 returning owner";
  assert.equal((await db.query(change)).rows.length, 1);
  assert.equal((await db.query(change)).rows.length, 0);
  await login(b);
  assert.deepEqual(await list(), []);
  await db.exec(insert(b));
  assert.deepEqual(await list(), [{ owner: b }]);
  for (const query of [
    "update chart_state set revision=3",
    "delete from chart_state",
  ]) {
    assert.equal(
      (await db.query(query + ` where owner='${a}' returning owner`)).rows
        .length,
      0,
    );
  }
  await assert.rejects(
    db.exec(`update chart_state set owner='${a}'`),
    /permission denied/,
  );
  await db.exec("delete from chart_state");
  assert.deepEqual(await list(), []);
  await login(a);
  assert.deepEqual(await list(), [{ owner: a }]);
  await login("");
  assert.deepEqual(await list(), []);
  await db.exec("reset role;set role anon");
  for (const query of [
    "select * from chart_state",
    insert(b),
    "update chart_state set revision=3",
    "delete from chart_state",
  ])
    await assert.rejects(db.exec(query), /permission denied/);
});
