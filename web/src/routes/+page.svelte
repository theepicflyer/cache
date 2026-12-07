<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { loaded, query } from 'warren/web';
	import CategoryGlyph from '#lib/components/CategoryGlyph.svelte';
	import CategoryTile from '#lib/components/CategoryTile.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Money from '#lib/components/Money.svelte';
	import Ring from '#lib/components/Ring.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import TransactionRow from '#lib/components/TransactionRow.svelte';
	import { day, money, month, signedMoney } from '#lib/format.ts';
	import { settle } from '#lib/motion.svelte.ts';
	import { entry } from '#lib/state.svelte.ts';
	import type { BudgetLine, FundLine, Home } from '#lib/types.ts';
	import { onMount } from 'svelte';

	const home = loaded<Home>(() => `/api/home${query({ month: page.url.searchParams.get('month') })}`);
	const data = $derived(home.data);
	const status = $derived(data?.status);

	// /?add=1 opens the add flow (the PWA shortcut).
	onMount(() => {
		if (page.url.searchParams.get('add')) {
			entry.add();
			replaceState('/', {});
		}
	});

	// Another month: the header's text and the cards slide in from the side it came from.
	let heading = $state<HTMLElement>();
	let body = $state<HTMLElement>();
	let shownMonth = '';
	$effect(() => {
		const m = data?.month;
		if (!m) return;
		if (shownMonth && m !== shownMonth) settle([heading, body], m > shownMonth ? 1 : -1);
		shownMonth = m;
	});

	/** How full a budget's ring is: 1 is the budget, past it the ring laps round again. */
	const used = (b: BudgetLine) => (b.budget > 0 ? Math.max(0, b.spent) / b.budget : b.spent > 0 ? 2 : 0);
	/** How far a fund is to its target, or null without one. */
	const toTarget = (f: FundLine) => (f.category.target ? Math.max(0, f.balance) / f.category.target : null);
	const LATEST = 5;
</script>

<svelte:head><title>{data ? month(data.month) : 'Home'} · Cache</title></svelte:head>

{#if !data || !status}
	<Skeleton />
{:else}
	<Habitat class="bh-habitat--page bh-habitat--slim" bounce kind="oak" mood={status.over ? 'worried' : status.budgets.length && !status.total_spent ? 'sleepy' : 'happy'}>
		<div class="month-head">
			<a class="month-head__arrow wn-press" href="/?month={data.prev_month}" aria-label="Previous month"><Icon name="chevron-left" size={20} /></a>
			<h1 class="month-head__title" bind:this={heading}>{month(data.month)}</h1>
			{#if data.is_current}
				<span class="month-head__arrow is-off" aria-hidden="true"><Icon name="chevron-right" size={20} /></span>
			{:else}
				<a class="month-head__arrow wn-press" href="/?month={data.next_month}" aria-label="Next month"><Icon name="chevron-right" size={20} /></a>
			{/if}
		</div>
		{#if !data.is_current}<a class="month-head__today" href="/">Back to this month</a>{/if}
	</Habitat>

	{#if !status.budgets.length && !status.funds.length}
		<div class="bh-card">
			<Empty who="kayu" mood="sleepy" title="No categories yet">
				Add the categories you spend in, each with a monthly budget, and any sinking funds.
				<div class="actions" style="justify-content:center;margin-top:12px">
					<a class="bh-btn bh-btn--primary wn-press" href="/categories/new"><Icon name="plus" size={20} /> Add a category</a>
				</div>
			</Empty>
		</div>
	{:else}
		<div class="cols" bind:this={body}>
			<div class="stack">
				{#if status.budgets.length}
					<section class="bh-card" aria-labelledby="budgets-title">
						<div class="bh-card__head">
							<h2 class="bh-card__title section-title" id="budgets-title">Budgets</h2>
							<a class="card-link" href="/trends">Trends</a>
						</div>
						<div class="rings">
							{#each status.budgets as b (b.category.id)}
								<a class="ring-cell wn-press" href="/history{query({ category: b.category.id, month: data.month })}">
									<Ring value={used(b)} label="{b.category.name}: {money(b.spent)} spent of {money(b.budget)}"><CategoryGlyph category={b.category} size={24} /></Ring>
									<span class="ring-cell__name">{b.category.name}</span>
									{#if b.left < 0}
										<span class="ring-cell__left is-over">{money(-b.left)} over</span>
									{:else}
										<span class="ring-cell__left">{money(b.left)} left</span>
									{/if}
								</a>
							{/each}
						</div>
					</section>
				{/if}

				{#if status.funds.length}
					<section class="bh-card" aria-labelledby="funds-title">
						<div class="bh-card__head">
							<h2 class="bh-card__title section-title" id="funds-title">Funds</h2>
						</div>
						<div class="funds">
							{#each status.funds as f (f.category.id)}
								{@const t = toTarget(f)}
								<a class="fund-row wn-press" href="/categories/{f.category.id}">
									{#if t !== null}
										<Ring value={t} size={48} stroke={6} tone="fund" label="{Math.floor(t * 100)}% of the target"><CategoryGlyph category={f.category} size={20} /></Ring>
									{:else}
										<span class="fund-row__disc"><CategoryGlyph category={f.category} size={20} /></span>
									{/if}
									<span class="fund-row__text">
										<span class="fund-row__name">{f.category.name}</span>
										{#if t !== null && f.category.target}
											<span class="bh-tag" class:bh-tag--in={t >= 1}>{#if t >= 1}<span class="tag-unit">Reached</span>{money(f.category.target)}{:else}{Math.floor(t * 100)}%<span class="tag-unit">of {money(f.category.target)}</span>{/if}</span>
										{:else if f.topup}
											<span class="bh-tag"><Icon name="repeat" size={14} />+{money(f.topup)}<span class="tag-unit">a month</span></span>
										{/if}
									</span>
									<span class="fund-row__balance" class:over-text={f.balance < 0}><Money value={f.balance} /></span>
								</a>
							{/each}
						</div>
					</section>
				{/if}
			</div>

			<div class="stack">
				{#if data.upcoming.length}
					<section class="bh-card" aria-labelledby="upcoming-title">
						<div class="bh-card__head">
							<h2 class="bh-card__title section-title" id="upcoming-title">Coming up</h2>
							<a class="card-link" href="/recurring">Recurring</a>
						</div>
						<div class="list list--flat">
							{#each data.upcoming as { date, rule } (rule.id + date)}
								<a class="spend wn-press" href="/recurring/{rule.id}">
									<CategoryTile category={rule.category} />
									<span class="spend__text">
										<span class="spend__title">{rule.title}</span>
										<span class="spend__sub"><span class="cat-pill">{rule.category.name}</span><span class="spend__freq"><Icon name="repeat" size={14} />{rule.frequency}</span></span>
									</span>
									<span class="bh-row__end">
										<span class="spend__amount" class:is-in={rule.type === 'income'}>{signedMoney(rule.amount, rule.type)}</span>
										<span class="bh-when"><Icon name="calendar" size={14} />{day(date)}</span>
									</span>
								</a>
							{/each}
						</div>
					</section>
				{/if}

				<section class="bh-card" aria-labelledby="recent-title">
					<div class="bh-card__head">
						<h2 class="bh-card__title section-title" id="recent-title">Latest</h2>
						<a class="card-link" href="/history{query({ month: data.month })}">See all</a>
					</div>
					{#if data.recent.length}
						<div class="list list--flat">
							{#each data.recent.slice(0, LATEST) as txn (txn.id)}<TransactionRow {txn} showDate />{/each}
						</div>
					{:else}
						<Empty who="kacang" mood="sleepy" title="Nothing spent yet">What you add for {month(data.month, 'name')} shows up here.</Empty>
					{/if}
				</section>
			</div>
		</div>
	{/if}
{/if}
