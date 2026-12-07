<script lang="ts">
	import { page } from '$app/state';
	import { loaded, query } from 'warren/web';
	import type { ChartData } from '#lib/charts.ts';
	import Back from '#lib/components/Back.svelte';
	import CategoryIcon from '#lib/components/CategoryIcon.svelte';
	import CategoryTile from '#lib/components/CategoryTile.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat, Trace } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import TransactionRow from '#lib/components/TransactionRow.svelte';
	import { money, month } from '#lib/format.ts';
	import { fullBy, progress } from '#lib/funds.ts';
	import { entry } from '#lib/state.svelte.ts';
	import type { CategoryDetail, Kind } from '#lib/types.ts';

	/** How a category is doing. Its settings are a screen further in (/categories/[id]/edit). */
	const detail = loaded<CategoryDetail>(() => `/api/categories/${page.params.id}`);
	const data = $derived(detail.data);
	const cat = $derived(data?.category);
	const trend = $derived(data?.history.kind === 'budget' ? data.history.trend : null);

	const KINDS: Record<Kind, string> = { budget: 'Budget', fund: 'Sinking fund', income: 'Income' };
	const SUBS: Record<Kind, string> = {
		budget: 'What was spent each month against its budget.',
		fund: "The balance at each month's end, and what was spent from it.",
		income: 'What came in each month.'
	};
	/** How many of the latest transactions to show; the rest are a tap away in History. */
	const LATEST = 8;
	/** "Nov 26", the chart's x axis. */
	const label = (m: string) => `${month(m, 'abbr')} ${m.slice(2, 4)}`;

	const chart = $derived.by((): ChartData | null => {
		const h = data?.history;
		if (!h) return null;
		const labels = h.months.map(label);
		if (h.kind === 'income') return { kind: 'income', labels, received: h.received };
		if (h.kind === 'fund') return { kind: 'fund', labels, balance: h.balances, spent: h.spent };
		return { kind: 'budget', labels, budget: h.trend.cells.map((c) => c.budget), spent: h.trend.cells.map((c) => c.spent) };
	});

	const balance = $derived(data?.balance ?? 0);
	const target = $derived(cat?.target ?? null);
	const full = $derived(data && cat ? fullBy(balance, data.amount_now, target, data.this_month.slice(0, 7)) : null);
</script>

<svelte:head><title>{cat?.name ?? 'Category'} · Cache</title></svelte:head>

{#if !data || !cat || !chart}
	<Skeleton />
{:else}
	<Habitat class="bh-habitat--page" bounce kind="oak" mood={cat.kind === 'fund' ? (balance < 0 ? 'worried' : 'happy') : trend?.consistently_over ? 'worried' : 'happy'}>
		<Back href="/settings" label="Settings" />
		<h1 class="page-title page-title--icon"><CategoryTile category={cat} />{cat.name}</h1>
		<div class="bh-facts">
			<span class="bh-tag">{KINDS[cat.kind]}</span>
			{#if cat.archived}<span class="bh-tag">Archived</span>{/if}
			{#if cat.kind === 'income'}
				{#if data.received_now}
					<span class="bh-tag bh-tag--in">{money(data.received_now)} this month</span>
				{:else if data.received_last}
					<span class="bh-tag">{money(data.received_last)} last month</span>
				{:else}
					<span class="bh-tag">Nothing yet this month</span>
				{/if}
			{:else if cat.kind === 'fund'}
				<span class="bh-tag bh-tag--in">+{money(data.amount_now)} a month</span>
			{:else}
				<span class="bh-tag">{money(data.amount_now)} a month</span>
			{/if}
		</div>
	</Habitat>

	<div class="cols">
		{#if cat.kind === 'fund'}
			<section class="bh-card" aria-labelledby="saved-title">
				<div class="bh-card__head"><h2 class="bh-card__title section-title" id="saved-title">Saved</h2></div>
				<div class="fund-now">
					{#if target}
						<Ring value={progress(balance, target)} size={48} stroke={6} tone="fund" label="{Math.round(progress(balance, target) * 100)}% of the target">
							{#if cat.display_icon}<CategoryIcon name={cat.display_icon} size={22} />{:else}<Trace name="acorn" size={24} />{/if}
						</Ring>
					{:else}
						<CategoryTile category={cat} />
					{/if}
					<span class="fund-now__text">
						<span class="fund-now__balance" class:over-text={balance < 0}>{money(balance)}</span>
						<span class="fund-now__sub">{target ? `of ${money(target)}` : 'No target set'}</span>
					</span>
					{#if target}<span class="bh-tag bh-tag--lg" class:bh-tag--in={full === 'reached'}>{Math.round(progress(balance, target) * 100)}%</span>{/if}
				</div>
				{#if full}
					<div class="bh-card__foot">
						{#if full === 'reached'}
							<span>Target reached</span><span class="bh-tag bh-tag--in"><Icon name="check" size={14} /> Full</span>
						{:else}
							<span>At +{money(data.amount_now)} a month</span><span class="bh-when"><Icon name="calendar" size={14} />Full by {month(full, 'short')}</span>
						{/if}
					</div>
				{/if}
				<div class="bh-card__tray">
					<button type="button" class="bh-btn bh-btn--secondary bh-btn--sm wn-press" onclick={() => entry.add(cat.id)}><Icon name="plus" size={18} /> Add expense</button>
					<a class="bh-btn bh-btn--ghost bh-btn--sm wn-press" href="/categories/{cat.id}/edit"><Icon name="pencil" size={18} /> Edit fund</a>
				</div>
			</section>
		{/if}

		<section class="bh-card" class:span-2={cat.kind !== 'fund'} aria-labelledby="hist-title">
			<div class="bh-card__head">
				<div class="bh-card__heading">
					<h2 class="bh-card__title section-title" id="hist-title">Last 12 months</h2>
					<p class="bh-card__sub">{SUBS[cat.kind]}</p>
				</div>
			</div>
			{#if cat.kind === 'budget'}<div class="legend" style="margin-bottom:8px"><span class="l-spent">Spent</span><span class="l-spent-over">Spent, over</span><span class="l-budget">Budget</span></div>{/if}
			<Chart data={chart} label="History" small />
			{#if trend?.months_counted}
				<div class="kpis" style="margin-top:16px">
					<div class="kpi"><span class="kpi__label">Average spent</span><span class="kpi__value">{money(trend.avg_spent)}</span><span class="kpi__sub">a month</span></div>
					<div class="kpi"><span class="kpi__label">Average budget</span><span class="kpi__value">{money(trend.avg_budget)}</span><span class="kpi__sub">a month</span></div>
					<div class="kpi">
						<span class="kpi__label">Months over</span><span class="kpi__value" class:over-text={trend.consistently_over}>{trend.months_over} of {trend.months_counted}</span><span class="kpi__sub"
							>{trend.total_over ? `${money(trend.total_over)} over in all` : 'never over'}</span
						>
					</div>
				</div>
			{/if}
			{#if cat.kind !== 'fund'}
				<div class="bh-card__tray">
					<button type="button" class="bh-btn bh-btn--secondary bh-btn--sm wn-press" onclick={() => entry.add(cat.id)}
						><Icon name="plus" size={18} /> Add {cat.kind === 'income' ? 'income' : 'expense'}</button
					>
					<a class="bh-btn bh-btn--ghost bh-btn--sm wn-press" href="/categories/{cat.id}/edit"><Icon name="pencil" size={18} /> Edit category</a>
				</div>
			{/if}
		</section>

		<section class="bh-card" class:span-2={cat.kind === 'fund'} aria-labelledby="spends-title">
			<div class="bh-card__head">
				<h2 class="bh-card__title section-title" id="spends-title">Latest</h2>
				{#if data.recent.length}<a class="card-link" href="/history{query({ category: cat.id })}">See all</a>{/if}
			</div>
			{#if data.recent.length}
				<div class="list list--flat">
					{#each data.recent.slice(0, LATEST) as txn (txn.id)}<TransactionRow {txn} showDate />{/each}
				</div>
			{:else}
				<Empty who={null} title="Nothing yet">Transactions in {cat.name} show up here.</Empty>
			{/if}
		</section>
	</div>
{/if}
