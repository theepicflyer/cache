<script lang="ts">
	import { page } from '$app/state';
	import { loaded, query } from 'warren/web';
	import CategoryTile from '#lib/components/CategoryTile.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Fact from '#lib/components/Fact.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import CategoryGlyph from '#lib/components/CategoryGlyph.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import Money from '#lib/components/Money.svelte';
	import { money, month, signedMoney } from '#lib/format.ts';
	import { settle } from '#lib/motion.svelte.ts';
	import type { Cell, FundTrend, Trends } from '#lib/types.ts';

	const trends = loaded<Trends>(() => `/api/trends${query({ months: page.url.searchParams.get('months'), end: page.url.searchParams.get('end') })}`);
	const a = $derived(trends.data);

	/** Months that count: finished, and with a budget or some spending. The server counts the same way. */
	const complete = $derived(a ? a.totals.filter((c) => !c.partial && (c.budget > 0 || c.spent !== 0)).length : 0);
	/** `Nov 26`, as the old charts labelled their x axis. */
	const label = (m: string) => `${month(m, 'abbr')} ${m.slice(2, 4)}`;
	const charts = $derived(
		a && {
			budget: { kind: 'budget' as const, labels: a.months.map(label), budget: a.totals.map((c) => c.budget), spent: a.totals.map((c) => c.spent), partial: a.totals.map((c) => c.partial) },
			net: { kind: 'net' as const, labels: a.months.map(label), net: a.flows.map((f) => f.net), partial: a.flows.map((f) => f.partial) }
		}
	);
	/** A fund's months: what each added or took away, and what it held at each month's end. */
	const fundChart = (f: FundTrend) => ({ kind: 'fundnet' as const, labels: a!.months.map(label), net: f.flows.map((x) => x.net), balance: f.balances.map((x) => x.balance), partial: f.flows.map((x) => x.month === a!.current) });
	const cellTitle = (c: Cell) => `${month(c.month)}: ${money(c.spent)} of ${money(c.budget)}`;
	/** The budget as a share of the spend, for the tick on an over-budget meter. */
	const spans = [6, 12, 24];

	// Other months: earlier or later slide in from their side; another span cross-fades.
	let heading = $state<HTMLElement>();
	let body = $state<HTMLElement>();
	let shown = '';
	$effect(() => {
		if (!a) return;
		const now = `${a.span} ${a.end}`;
		if (shown && now !== shown) {
			const [span, end] = shown.split(' ');
			settle([heading, body], Number(span) !== a.span ? 0 : a.end > end! ? 1 : -1);
		}
		shown = now;
	});
</script>

<svelte:head><title>Trends · Cache</title></svelte:head>

{#if !a}
	<Skeleton />
{:else}
	<Habitat class="bh-habitat--page" bounce kind="oak" mood={a.flagged.length ? 'worried' : 'happy'}>
		<span class="bh-habitat__eyebrow">
			<span class="month-nav"><a href="/trends{query({ months: a.span, end: a.prev_end })}" aria-label="Earlier"><Icon name="chevron-left" size={16} /></a></span>
			{month(a.months[0] ?? a.end, 'short')} to {month(a.end, 'short')}
			<span class="month-nav">
				{#if a.next_end}
					<a href="/trends{query({ months: a.span, end: a.next_end })}" aria-label="Later"><Icon name="chevron-right" size={16} /></a>
				{:else}
					<span aria-hidden="true"><Icon name="chevron-right" size={16} /></span>
				{/if}
			</span>
		</span>
		<h1 class="page-title">Trends</h1>
		<!-- the counts are the summary card's; the header only says when there are none yet -->
		<p class="bh-habitat__sub" bind:this={heading} hidden={!!complete}>No complete months yet</p>
	</Habitat>

	<nav class="bh-seg seg-bar" aria-label="Months shown">
		{#each spans as n (n)}
			<a class="bh-seg__opt wn-press" class:is-on={a.span === n} href="/trends{query({ months: n, end: a.end })}" aria-current={a.span === n ? 'page' : undefined}>{n} months</a>
		{/each}
	</nav>

	{#if !a.categories.length && !a.funds.length}
		<div class="bh-card"><Empty who={null} title="Nothing to compare yet">Trends appear once you have budgets and a month of transactions.</Empty></div>
	{:else if charts}
		<div class="cols" bind:this={body}>
			<section class="bh-card span-2" aria-labelledby="kpi-title">
				<h2 class="sr-only" id="kpi-title">Summary</h2>
				<div class="kpis">
					<div class="kpi">
						<span class="kpi__label">Months over budget</span>
						<span class="kpi__value" class:over-text={a.months_over}>{a.months_over} of {complete}</span>
					</div>
					<div class="kpi">
						<span class="kpi__label">Average spent</span>
						<span class="kpi__value" class:over-text={a.avg_spent > a.avg_budget}><Money value={a.avg_spent} /></span>
					</div>
					<div class="kpi">
						<span class="kpi__label">Average budget</span>
						<span class="kpi__value"><Money value={a.avg_budget} /></span>
					</div>
				</div>
			</section>

			<section class="bh-card span-2" aria-labelledby="trend-title">
				<div class="bh-card__head bh-card__head--wrap">
					<div class="bh-card__heading">
						<h2 class="bh-card__title section-title" id="trend-title">Spent against budget</h2>
						{#if a.current}<p class="bh-card__sub">{month(a.current, 'name')} is still running, so it's faded and left out of the counts.</p>{/if}
					</div>
					<span class="legend"><span class="l-spent">Spent</span><span class="l-spent-over">Spent, over</span><span class="l-budget">Budget</span>{#if a.current}<span class="l-running">Running</span>{/if}</span>
				</div>
				<Chart data={charts.budget} label="Monthly spending against the total budget" />
			</section>

			{#if a.flagged.length}
				<section class="bh-card" aria-labelledby="flag-title">
					<div class="bh-card__head">
						<div class="bh-card__heading">
							<h2 class="bh-card__title section-title" id="flag-title">Over most months</h2>
							<p class="bh-card__sub">Average spent a month against the budget.</p>
						</div>
					</div>
					<div class="list list--flat">
						{#each a.flagged as t (t.category.id)}
							<a class="spend wn-press" href="/categories/{t.category.id}">
								<CategoryTile category={t.category} />
								<span class="spend__text">
									<span class="spend__title">{t.category.name}</span>
									<span class="spend__sub"><span class="bh-tag bh-tag--over">Over in {t.months_over} of {t.months_counted} months</span></span>
								</span>
								<span class="bh-row__end">
									<span class="spend__amount">{money(t.avg_spent)}</span>
									<span class="bh-row__detail">of {money(t.avg_budget)}{t.avg_percent ? ` (${t.avg_percent}%)` : ''}</span>
								</span>
							</a>
						{/each}
					</div>
					<div class="bh-card__foot">
						<span>Spend less in these, or set each budget nearer its average so it reflects reality.</span>
						<a class="bh-btn bh-btn--secondary bh-btn--sm wn-press" href="/settings/budgets"><Icon name="pencil" size={18} /> Edit budgets</a>
					</div>
				</section>
			{/if}

			<section class="bh-card" class:span-2={!a.flagged.length} aria-labelledby="avg-title">
				<div class="bh-card__head">
					<div class="bh-card__heading">
						<h2 class="bh-card__title section-title" id="avg-title">Average month by category</h2>
						<p class="bh-card__sub">What each spends in a month on average, against its budget.</p>
					</div>
				</div>
				<div class="rings">
					{#each a.categories as t (t.category.id)}
						<a class="ring-cell wn-press" href="/categories/{t.category.id}">
							<Ring value={t.avg_budget > 0 ? Math.max(0, t.avg_spent) / t.avg_budget : t.avg_spent > 0 ? 2 : 0} label="{t.category.name}: {money(t.avg_spent)} a month against {money(t.avg_budget)}"
								><CategoryGlyph category={t.category} size={24} /></Ring
							>
							<span class="ring-cell__name">{t.category.name}</span>
							<span class="ring-cell__left">{money(t.avg_spent)} a month</span>
							{#if t.months_over}<span class="bh-tag ring-cell__tag" class:bh-tag--over={t.consistently_over}>Over in {t.months_over} of {t.months_counted}</span>{/if}
						</a>
					{/each}
				</div>
			</section>

			<section class="bh-card span-2" aria-labelledby="heat-title">
				<div class="bh-card__head bh-card__head--wrap">
					<div class="bh-card__heading">
						<h2 class="bh-card__title section-title" id="heat-title">Month by month</h2>
						<p class="bh-card__sub">Share of each month's budget spent. Tap a cell to see its spends.</p>
					</div>
					<span class="legend"><span class="l-under">Under</span><span class="l-near">Within 10%</span><span class="l-over">Over</span><span class="l-partial">Running</span></span>
				</div>
				<div class="heat-wrap">
					<table class="heat" class:heat--dots={a.span > 6}>
						<thead>
							<tr>
								<th class="heat__cat" scope="col"><span class="sr-only">Category</span></th>
								{#each a.months as m, i (m)}
									<th scope="col" title={month(m)}>
										<span class="heat__m">{month(m, 'abbr')}{#if m.endsWith('-01') || i === 0}<span class="heat__y">{m.slice(2, 4)}</span>{/if}</span>
										<span class="heat__i" aria-hidden="true">{month(m, 'abbr').slice(0, 1)}</span>
									</th>
								{/each}
								<th class="heat__sum" scope="col">Over</th>
							</tr>
						</thead>
						<tbody>
							{#each a.categories as t (t.category.id)}
								<tr>
									<td class="heat__cat"><a href="/categories/{t.category.id}">{t.category.name}</a></td>
									{#each t.cells as c (c.month)}
										<td class="t-{c.tone}" class:is-partial={c.partial} title={cellTitle(c)}>
											<a href="/history{query({ category: t.category.id, month: c.month })}" aria-label={cellTitle(c)}><span class="heat__v">{c.percent !== null ? `${c.percent}%` : c.spent ? money(c.spent) : '–'}</span></a>
										</td>
									{/each}
									<td class="heat__sum" class:over-text={t.consistently_over}>{t.months_over}/{t.months_counted}</td>
								</tr>
							{/each}
							<tr class="heat__all">
								<td class="heat__cat">All budgets</td>
								{#each a.totals as c (c.month)}
									<td class="t-{c.tone}" class:is-partial={c.partial} title={cellTitle(c)}><span class="heat__v">{c.percent !== null ? `${c.percent}%` : '–'}</span></td>
								{/each}
								<td class="heat__sum">{a.months_over}/{complete}</td>
							</tr>
						</tbody>
					</table>
				</div>
			</section>

			{#if a.flows_counted || a.avg_income}
				<section class="bh-card span-2" aria-labelledby="flow-title">
					<div class="bh-card__head bh-card__head--wrap">
						<div class="bh-card__heading">
							<h2 class="bh-card__title section-title" id="flow-title">Left over</h2>
							<p class="bh-card__sub">Income less everything spent from budgets and funds, each month.</p>
						</div>
						<span class="legend"><span class="l-spent">Left over</span><span class="l-spent-over">Short</span>{#if a.current}<span class="l-running">Running</span>{/if}</span>
					</div>
					<Chart data={charts.net} label="What was left over each month" small />
					<div class="kpis kpis--sm">
						<div class="kpi"><span class="kpi__label">Average in</span><span class="kpi__value in-text"><Money value={a.avg_income} /></span></div>
						<div class="kpi"><span class="kpi__label">Average out</span><span class="kpi__value"><Money value={a.avg_out} /></span></div>
						<div class="kpi">
							<span class="kpi__label">Average {a.avg_net < 0 ? 'short' : 'left over'}</span><span class="kpi__value" class:over-text={a.avg_net < 0}><Money value={a.avg_net} /></span>
						</div>
					</div>
				</section>
			{/if}

			{#if a.funds.length}
				<!-- each fund a card of its own inside Funds: what it holds, what goes in each month, what went out this month, and where it is heading -->
				<section class="bh-card bh-card--group span-2" aria-labelledby="funds-title">
					<div class="bh-card__head bh-card__head--wrap">
						<h2 class="bh-card__title section-title" id="funds-title">Funds</h2>
						<span class="legend"><span class="l-added">Added</span><span class="l-spent-over">Taken out</span><span class="l-line">Balance</span></span>
					</div>
					<div class="bh-card__items two-up">
					{#each a.funds as f (f.category.id)}
						<section class="bh-card bh-card--inner fund-card" aria-labelledby="fund-{f.category.id}">
							<div class="bh-card__head">
								<a class="fund-card__name wn-press" href="/categories/{f.category.id}">
									<CategoryTile category={f.category} />
									<h3 class="bh-card__title" id="fund-{f.category.id}">{f.category.name}</h3>
								</a>
								<span class="fund-card__balance" class:over-text={f.balance_now < 0}><Money value={f.balance_now} /></span>
							</div>
							<div class="bh-tags fund-card__tags">
								<Fact icon="repeat" value="+{money(f.topup_now)}" tone="in" after="a month" />
								{#if f.spent_now > 0}<Fact value={signedMoney(f.spent_now, 'expense')} tone="out" after="in {month(a.months.at(-1)!, 'abbr')}" />{:else}<span class="bh-tag">Nothing spent in {month(a.months.at(-1)!, 'name')}</span>{/if}
							</div>
							<Chart data={fundChart(f)} label="What {f.category.name} gained or lost each month, and its balance at each month's end" small />
							<div class="bh-card__foot">
								<span>3-month average</span>
								{#if f.trend_now === 0}
									<span class="bh-tag">Holding steady</span>
								{:else}
									<Fact icon={f.trend_now > 0 ? 'arrow-up' : 'arrow-down'} value={signedMoney(Math.abs(f.trend_now), f.trend_now > 0 ? 'income' : 'expense')} tone={f.trend_now > 0 ? 'in' : 'out'} after="a month" />
								{/if}
							</div>
						</section>
					{/each}
					</div>
				</section>
			{/if}
		</div>
	{/if}
{/if}
