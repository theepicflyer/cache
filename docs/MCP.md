# MCP server (`/mcp`)

Cache has a Model Context Protocol (MCP) endpoint at **`/mcp`**, so Claude (a claude.ai custom connector, Claude Code, or any MCP client) can read the household ledger and change it as the app can: transactions, categories, monthly amounts and recurring rules. The server and its sign-in come from [Warren](https://github.com/theepicflyer/warren); the tools are in `server/src/tools.ts`, on the same services as the app, so agents see the same numbers.

## Sign-in

Sign-in is OAuth, through Pocket ID: Warren runs an OAuth proxy in front of it. A client discovers it from `/.well-known/oauth-protected-resource`, registers itself (Dynamic Client Registration), and sends you to Pocket ID to sign in with your passkey. Anyone who can sign in to the app can connect, and gets every tool. There are no API tokens.

Registration only accepts redirect URIs on `MCP_ALLOWED_REDIRECT_URIS` (space-separated). The default covers claude.ai, claude.com, Meta Muse and loopback (`http://localhost:*`, `http://127.0.0.1:*`). The Pocket ID client needs `https://cache.example.com/oauth/callback` as a callback URL as well as the browser one.

The ledger is shared, so tools do no per-person filtering; `created_by` records who added a transaction.

## Connecting

claude.ai: Settings → Connectors → Add custom connector → `https://cache.example.com/mcp`.

Claude Code:

```sh
claude mcp add --transport http cache https://cache.example.com/mcp
```

then run `/mcp` in Claude Code to sign in.

> **Write access.** A connected client can add, edit and **permanently delete** transactions, categories and recurring rules, and change budgets. Nothing it does can be undone from the app, but every change is in the audit log (`warren_audit`) with the row before and after. Review what it proposes.

## Tools

Amounts are 2-decimal strings in dollars (`$`), dates `YYYY-MM-DD`, months
`YYYY-MM`. Every transaction has a `type`, `expense` or `income`, and a positive
`amount`. Categories are `budget`, `fund` or `income` (salary and the like).
Income in a budget or fund category is money back (a refund, or money put into a
fund), so a budget's or fund's `spent` is net of it. `income` is what the income
categories received, `out` is what budgets and funds spent, and `net` is income
minus out. `date` is when it happened; `month` is the month it counts toward.
Every tool except `get_ledger_info` first creates any recurring entries that
have fallen due. Those entries are `pending: true` (unless the rule has `auto_confirm`) until someone confirms them
(in the app or with `confirm_transactions`), and a pending entry counts toward
no total: budgets, funds, income, `flow`, `total_expenses` and the rest are
confirmed figures only.

Read:

| Tool | What it returns |
| --- | --- |
| `get_ledger_info` | Currency (`$`), today, the current month, who is signed in, whether writes are allowed, and what the fields mean. |
| `list_categories` | Categories with kind (budget, fund or income), this month's amount (null for income), and for funds the balance and target. |
| `list_transactions` | A page of transactions (filter by `month`, `date_from`/`date_to`, `category_id`, `type`, `pending`, `search`), the total count, `pending_count`, and `total_expenses` and `total_income` of the confirmed ones. Limit is capped at 500. |
| `get_month_summary` | Per budget category: budget, spent, left, over. Per fund: top-up, spent, month-end balance. Per income category: received. The month's `flow` (income, out, net). Pace for the current month. `pending`: how many recurring entries for the month still wait to be confirmed and what they add up to. |
| `get_budget_analysis` | Per budget category per month budget and spent, months over, averages, `consistently_over`; monthly totals; fund balance series; `flows`: income, out and net per month with their averages. Running months are `partial` and left out of counts and averages. |
| `list_recurring` | Recurring rules with type, schedule, next date, the month that entry will count toward, and `auto_confirm`. |

Write:

| Tool | What it does |
| --- | --- |
| `add_transaction` | Adds an expense or income. `type` defaults from the category (`income` for an income category, else `expense`), `date` to today, `month` to the date's month. |
| `update_transaction` | Partial update of one transaction, including its type. A pending entry stays pending unless `confirm: true` is passed. |
| `confirm_transactions` | Confirms pending recurring entries by id, so they count. Returns the ones confirmed and the ids that already were. |
| `delete_transaction` | Deletes one transaction. Deleting a pending recurring entry skips that occurrence; the rule doesn't make it again. |
| `save_category` | Creates a category, or changes one by `id` (only the fields passed): name, kind, icon, archived, and `monthly_amount` from `from_month` (default the current month) on; funds also `opening_balance` and `target`. Earlier months keep their amounts. |
| `delete_category` | Deletes a category, or archives it when it has transactions or recurring rules. |
| `set_monthly_amounts` | Sets several budgets and fund top-ups at once from `from_month` on. |
| `save_recurring` | Creates a recurring rule, or changes one by `id` (only the fields passed), including pausing and resuming it and `auto_confirm` (its entries are made confirmed instead of pending; default false). Entries already made stay as they are; anything that has fallen due is created at once. |
| `delete_recurring` | Deletes a rule. Entries it made stay and lose the link. |

Bad input (unknown category, bad date, an amount that is not more than 0 or has
more than 2 decimals, an unknown type, an expense in an income category, a
duplicate category name) comes
back as an MCP error result with a message the agent can act on.
