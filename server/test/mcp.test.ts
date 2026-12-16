import net from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { auditLog } from "warren/server";
import * as ledger from "../src/ledger.js";
import { today } from "../src/months.js";
import { testCache } from "./helpers.js";

let cache: ReturnType<typeof testCache>;
let base: string;
const NOW = today("Asia/Singapore");
const MONTH = NOW.slice(0, 7);

beforeAll(async () => {
  const port = await new Promise<number>((resolve) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => resolve(p));
    });
  });
  cache = testCache({ PORT: String(port), HOST: "127.0.0.1", MCP_DEV_USER: "Alice" });
  base = `http://127.0.0.1:${port}`;
  await cache.app.start();
});
afterAll(() => cache.app.stop());

async function rpc(method: string, params: unknown) {
  const res = await fetch(`${base}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const text = await res.text();
  return JSON.parse(text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5)).join("") || text);
}
/** Call a tool: its data, or the error text when it refused. */
async function call(name: string, args: unknown = {}): Promise<any> {
  const out = await rpc("tools/call", { name, arguments: args });
  const text = out.result?.content?.[0]?.text ?? JSON.stringify(out.error);
  return out.result && !out.result.isError ? JSON.parse(text) : { error: text };
}

test("the tools are listed, with reads marked read-only", async () => {
  const tools = (await rpc("tools/list", {})).result.tools;
  expect(Object.fromEntries(tools.map((t: any) => [t.name, t.annotations.readOnlyHint]))).toEqual({
    add_transaction: false, confirm_transactions: false, delete_category: false, delete_recurring: false, delete_transaction: false, get_budget_analysis: true,
    get_ledger_info: true, get_month_summary: true, list_categories: true, list_recurring: true, list_transactions: true,
    save_category: false, save_recurring: false, set_monthly_amounts: false, update_transaction: false,
  });
  const info = await call("get_ledger_info");
  expect(info).toMatchObject({ currency: "$", today: NOW, current_month: MONTH, can_write: true, signed_in_as: { name: "Alice" } });
});

test("log, find, change and delete a transaction, seeing where its category stands", async () => {
  const food = cache.category("Food", "budget", 300, { from_month: MONTH });
  const travel = cache.category("Travel", "fund", 200, { from_month: MONTH, opening_balance: 10000, target: 360000 });
  const pay = cache.category("Salary", "income");
  cache.category("Old", "budget", 0, { archived: true });

  const cats = await call("list_categories");
  expect(cats.categories).toEqual([
    { id: food.id, name: "Food", kind: "budget", archived: false, monthly_amount: "300.00" },
    { id: travel.id, name: "Travel", kind: "fund", archived: false, monthly_amount: "200.00", balance: "300.00", target: "3600.00" },
    { id: pay.id, name: "Salary", kind: "income", archived: false, monthly_amount: null },
  ]);
  expect((await call("list_categories", { include_archived: true })).categories).toHaveLength(4);

  const added = await call("add_transaction", { amount: 12.5, title: "Weekly groceries", category_id: food.id });
  expect(added.transaction).toMatchObject({ date: NOW, month: MONTH, type: "expense", amount: "12.50", category: { name: "Food", kind: "budget" }, created_by: { name: "Alice" } });
  expect(added.category_month).toEqual({ category_id: food.id, name: "Food", kind: "budget", month: MONTH, budget: "300.00", spent: "12.50", left: "287.50", over: false });
  // the type follows the category when left out
  const salary = await call("add_transaction", { amount: "4000", title: "Pay", category_id: pay.id });
  expect([salary.transaction.type, salary.category_month.received]).toEqual(["income", "4000.00"]);
  const flights = await call("add_transaction", { amount: "450.00", title: "Flights", category_id: travel.id, note: " return " });
  expect(flights.category_month).toMatchObject({ topup: "200.00", spent: "450.00", balance: "-150.00" });
  expect(flights.transaction.note).toBe("return");

  for (const [args, reason] of [
    [{ amount: "12.505", title: "x", category_id: food.id }, "at most 2 decimal places"],
    [{ amount: "$5", title: "x", category_id: food.id }, "plain positive number"],
    [{ amount: 0, title: "x", category_id: food.id }, "more than 0"],
    [{ amount: 5, title: " ", category_id: food.id }, "title must not be empty"],
    [{ amount: 5, title: "x", category_id: 9999 }, "no category with id 9999"],
    [{ amount: 5, title: "x", category_id: pay.id, type: "expense" }, "Salary is for income"],
    [{ amount: 5, title: "x", category_id: food.id, date: "5 May" }, "date must be a date like 2026-05-20"],
    [{ amount: 5, title: "x", category_id: food.id, month: "May" }, "month must be a month like 2026-05"],
    [{ amount: 5, title: "x", category_id: food.id, type: "refund" }, 'type must be one of "expense", "income"'],
  ] as const) {
    expect((await call("add_transaction", args)).error).toContain(reason);
  }

  const id = added.transaction.id;
  const found = await call("list_transactions", { search: "GROCER" });
  expect([found.total, found.total_expenses, found.total_income, found.has_more, found.transactions[0].id]).toEqual([1, "12.50", "0.00", false, id]);
  const page = await call("list_transactions", { month: MONTH, limit: 2 });
  expect([page.total, page.transactions.length, page.has_more, page.total_expenses, page.total_income]).toEqual([3, 2, true, "462.50", "4000.00"]);
  expect((await call("list_transactions", { date_from: "2030-01-02", date_to: "2030-01-01" })).error).toContain("date_from is after date_to");

  // changing the date moves the month with it, unless the month was set apart
  const moved = await call("update_transaction", { id, date: "2026-01-15", amount: "20" });
  expect([moved.changed, moved.transaction.month, moved.transaction.amount]).toEqual([["amount", "date"], "2026-01", "20.00"]);
  const apart = await call("update_transaction", { id, month: "2025-12" });
  expect((await call("update_transaction", { id, date: "2026-01-20" })).transaction.month).toBe("2025-12");
  expect(apart.category_month.month).toBe("2025-12");
  expect((await call("update_transaction", { id })).error).toContain("Nothing to change");
  expect((await call("update_transaction", { id, category_id: pay.id })).error).toContain("Salary is for income");
  expect((await call("update_transaction", { id: 9999, title: "x" })).error).toContain("no transaction with id 9999");

  const gone = await call("delete_transaction", { id });
  expect([gone.deleted.id, gone.category_month.spent]).toEqual([id, "0.00"]);
  expect(() => ledger.getTransaction(cache.db, id)).toThrow();
});

test("month summary, analysis and recurring rules", async () => {
  const summary = await call("get_month_summary");
  expect(summary).toMatchObject({
    month: MONTH, is_current_month: true,
    budget_totals: { budget: "300.00", spent: "0.00", left: "300.00", over: false, percent_used: 0, ahead_of_pace: false },
    fund_spent_total: "450.00",
    flow: { income: "4000.00", out: "450.00", net: "3550.00" },
  });
  expect(summary.days_left).toBeGreaterThanOrEqual(0);
  const past = await call("get_month_summary", { month: "2026-01" });
  expect([past.is_current_month, "days_left" in past, "ahead_of_pace" in past.budget_totals]).toEqual([false, false, false]);

  const a = await call("get_budget_analysis", { months: 3 });
  expect(a.current_month).toBe(MONTH);
  expect(a.categories[0]).toMatchObject({ name: "Food", budget_now: "300.00", months_counted: 0, consistently_over: false });
  expect(a.funds[0]).toMatchObject({ name: "Travel", topup_now: "200.00", balance_at_end: "-150.00", target: "3600.00" });
  expect(a.flows.by_month.at(-1)).toMatchObject({ income: "4000.00", out: "450.00", partial: true });
  expect((await call("get_budget_analysis", { months: 40 })).error).toContain("between 1 and 36");

  const food = (await call("list_categories")).categories[0];
  ledger.createRecurring(cache.db, null, { title: "Transit bill", amount: 9640, category_id: food.id, start_date: NOW, month_offset: -1 });
  const rules = (await call("list_recurring")).recurring;
  expect(rules).toHaveLength(1);
  // reading the list created today's entry, as opening the app would
  expect(rules[0]).toMatchObject({ title: "Transit bill", amount: "96.40", frequency: "Monthly", counts_toward: "previous month", last_created: NOW, paused: false });
  expect(rules[0].next_date > NOW).toBe(true);
  const transit = (await call("list_transactions", { search: "transit" })).transactions[0];
  expect(transit).toMatchObject({ recurring_id: rules[0].id, created_by: null, pending: true });

  // the recurring entry is pending: listed, counted apart, and in no total until it is confirmed
  const owed = await call("list_transactions", { pending: true });
  expect([owed.total, owed.pending_count, owed.total_expenses]).toEqual([1, 1, "0.00"]);
  expect((await call("list_transactions", { pending: false })).pending_count).toBe(0);
  const before = await call("get_month_summary", { month: transit.month });
  expect(before.pending).toEqual({ count: 1, expenses: "96.40", income: "0.00" });
  const spentBefore = before.budget_totals.spent;
  const confirmed = await call("confirm_transactions", { ids: [transit.id, transit.id] });
  expect(confirmed.confirmed.map((t: any) => [t.id, t.pending])).toEqual([[transit.id, false]]);
  expect(confirmed.already_confirmed).toEqual([]);
  expect((await call("confirm_transactions", { ids: [transit.id] })).already_confirmed).toEqual([transit.id]);
  expect((await call("confirm_transactions", { ids: [99999] })).error).toContain("no transaction");
  const after = await call("get_month_summary", { month: transit.month });
  expect(after.pending.count).toBe(0);
  expect(Number(after.budget_totals.spent) - Number(spentBefore)).toBeCloseTo(96.4);
});

test("create, change and delete categories and their monthly amounts", async () => {
  const made = await call("save_category", { name: "Pets", monthly_amount: "80" });
  expect(made).toEqual({ created: true, category: { id: expect.any(Number), name: "Pets", kind: "budget", archived: false, monthly_amount: "80.00" } });
  const pets = made.category.id;
  const fund = (await call("save_category", { name: "Car", kind: "fund", monthly_amount: 150, opening_balance: "1000", target: 5000 })).category;
  expect(fund).toMatchObject({ kind: "fund", monthly_amount: "150.00", balance: "1150.00", target: "5000.00" });

  // a change from a later month leaves this month's amount alone
  const next = await call("save_category", { id: pets, monthly_amount: 120, from_month: "2999-01" });
  expect(next.category.monthly_amount).toBe("120.00");
  expect(ledger.amountFor(cache.db, pets, MONTH)).toBe(8000);
  expect((await call("save_category", { id: pets, name: "Pet care" })).category.name).toBe("Pet care");

  const bulk = await call("set_monthly_amounts", { amounts: [{ category_id: pets, amount: "90.50" }, { category_id: fund.id, amount: 150 }] });
  expect([bulk.changed, bulk.categories.map((c: any) => c.monthly_amount)]).toEqual([1, ["90.50", "150.00"]]);

  for (const [tool, args, reason] of [
    ["save_category", { name: "pet care" }, "already a category called"],
    ["save_category", { id: pets }, "Nothing to change"],
    ["save_category", { id: pets, target: 100 }, "Only funds"],
    ["save_category", { name: "Bonus", kind: "income", monthly_amount: 5 }, "no monthly amount"],
    ["save_category", { id: pets, monthly_amount: "-5" }, "0 or more"],
    ["set_monthly_amounts", { amounts: [{ category_id: 9999, amount: 1 }] }, "no category with id 9999"],
    ["delete_category", { id: 9999 }, "no category with id 9999"],
  ] as const) {
    expect((await call(tool, args)).error).toContain(reason);
  }

  await call("add_transaction", { amount: 20, title: "Vet", category_id: pets });
  expect(await call("delete_category", { id: pets })).toMatchObject({ result: "archived" });
  expect(await call("delete_category", { id: fund.id })).toMatchObject({ result: "deleted" });
  expect((await call("add_transaction", { amount: 5, title: "x", category_id: pets })).error).toContain("archived");
});

test("create, change, pause and delete recurring rules", async () => {
  const bills = (await call("save_category", { name: "Bills", monthly_amount: 500 })).category;
  const pay = (await call("list_categories")).categories.find((c: any) => c.kind === "income");

  expect((await call("save_recurring", { title: "Phone" })).error).toContain("needs title, amount and category_id");
  const made = await call("save_recurring", { title: "Phone", amount: "30", category_id: bills.id, counts_toward: "previous month" });
  // starting today, today's entry is made at once
  expect(made).toMatchObject({ created: 1, rule: { title: "Phone", type: "expense", amount: "30.00", start_date: NOW, counts_toward: "previous month", paused: false } });
  const id = made.rule.id;

  const changed = await call("save_recurring", { id, amount: 35, every: 3, end_date: "2999-12-31" });
  expect(changed.rule).toMatchObject({ amount: "35.00", every: 3, frequency: "Every 3 months", end_date: "2999-12-31", title: "Phone" });
  expect((await call("list_transactions", { search: "Phone" })).transactions[0].amount).toBe("30.00");

  expect((await call("save_recurring", { id, paused: true })).rule.paused).toBe(true);
  expect((await call("save_recurring", { id, paused: false })).rule.paused).toBe(false);
  expect(made.rule.auto_confirm).toBe(false);
  expect((await call("save_recurring", { id, auto_confirm: true })).rule.auto_confirm).toBe(true);
  expect((await call("save_recurring", { id, amount: 36 })).rule.auto_confirm).toBe(true); // kept when not passed
  expect((await call("save_recurring", { id, category_id: pay.id })).rule).toMatchObject({ type: "income", category: { kind: "income" } });
  expect((await call("save_recurring", { id, type: "expense" })).error).toContain("is for income");
  expect((await call("save_recurring", { id, start_date: "2026-13-01" })).error).toBeDefined();

  expect((await call("delete_recurring", { id })).deleted.id).toBe(id);
  expect((await call("list_recurring")).recurring.find((r: any) => r.id === id)).toBeUndefined();
  expect((await call("list_transactions", { search: "Phone" })).transactions[0].recurring_id).toBeNull();
  expect((await call("delete_recurring", { id })).error).toContain("no recurring rule");
});

test("every change is in the audit log with who made it and how", async () => {
  const cat = (await call("save_category", { name: "Audited", monthly_amount: 10 })).category;
  const tx = (await call("add_transaction", { amount: 4, title: "Tea", category_id: cat.id })).transaction;
  await call("delete_transaction", { id: tx.id });
  const rows = auditLog(cache.db, { table: "transactions", rowId: tx.id }).reverse();
  expect(rows.map((r) => [r.via, r.detail, r.action])).toEqual([["mcp", "add_transaction", "insert"], ["mcp", "delete_transaction", "delete"]]);
  expect(rows[1]!.before).toMatchObject({ title: "Tea", amount: 400 });
  expect(rows[0]!.userId).toBe(cache.user("Alice").id);
  expect(auditLog(cache.db, { table: "monthly_amounts" })[0]).toMatchObject({ via: "mcp", detail: "save_category", after: { category_id: cat.id, amount: 1000 } });

  // the app's API is the person's, from the web
  const alice = await cache.as("Alice");
  const made = await alice.send("POST", "/api/categories", { name: "From the app", kind: "budget", amount: "5" });
  expect(auditLog(cache.db, { table: "categories", rowId: made.body.category.id })[0]).toMatchObject({ via: "web", detail: "POST /api/categories", action: "insert" });
});
