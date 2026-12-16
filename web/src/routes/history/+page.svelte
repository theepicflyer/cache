<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { fade, flip, get, loaded, query, row } from 'warren/web';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import TransactionRow from '#lib/components/TransactionRow.svelte';
	import { addDays, day, money, month, signedMoney, weekRange, weekStart } from '#lib/format.ts';
	import { toasts } from '#lib/state.svelte.ts';
	import type { History } from '#lib/types.ts';
	import { untrack } from 'svelte';

	const params = $derived(page.url.searchParams);
	const filters = $derived({
		q: params.get('q') ?? '',
		type: params.get('type') ?? '',
		month: params.get('month') ?? '',
		category: params.get('category') ?? ''
	});

	const history = loaded<History>(() => `/api/history${query({ ...filters, page: params.get('page') })}`);
	const data = $derived(history.data);

	/** Older pages appended by "Load older transactions"; they belong to the first page they were loaded under. */
	let older = $state<History[]>([]);
	let loadingOlder = $state(false);
	$effect(() => {
		void history.data;
		older = [];
	});
	const last = $derived(older.at(-1) ?? data);

	/** Every loaded page's days as one list; a day cut across two pages is one day. */
	const days = $derived.by(() => {
		const out: { date: string; rows: History['days'][number]['rows'] }[] = [];
		const byDate = new Map<string, (typeof out)[number]>();
		for (const chunk of data ? [data, ...older] : []) {
			for (const d of chunk.days) {
				const seen = byDate.get(d.date);
				if (seen) seen.rows = [...seen.rows, ...d.rows];
				else {
					const fresh = { date: d.date, rows: [...d.rows] };
					byDate.set(d.date, fresh);
					out.push(fresh);
				}
			}
		}
		return out;
	});

	/** The days in weeks, Monday to Sunday, newest first: each week is a card. */
	const weeks = $derived.by(() => {
		const out: { start: string; days: typeof days }[] = [];
		for (const d of days) {
			const start = weekStart(d.date);
			const last = out.at(-1);
			if (last?.start === start) last.days.push(d);
			else out.push({ start, days: [d] });
		}
		return out;
	});
	const thisWeek = $derived(data ? weekStart(data.today) : '');
	const weekName = (start: string) => (start === thisWeek ? 'This week' : start === addDays(thisWeek, -7) ? 'Last week' : null);

	/** What a set of rows took out and brought in. Pending recurring entries don't count until confirmed. */
	function flows(rows: History['days'][number]['rows']) {
		let out = 0;
		let inn = 0;
		for (const t of rows) if (!t.pending) t.type === 'income' ? (inn += t.amount) : (out += t.amount);
		return { out, in: inn };
	}

	/** A day's net: income in, expenses out (pending entries left out). */
	const dayTotal = (rows: History['days'][number]['rows']) => rows.reduce((sum, t) => (t.pending ? sum : sum + (t.type === 'income' ? t.amount : -t.amount)), 0);

	/** Older pages load on their own as the end of the list comes near; the button stays for when they don't. */
	function nearEnd(node: HTMLElement) {
		void older.length; // look again after each page arrives, in case the end is still in view
		const io = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && loadOlder(), { rootMargin: '600px 0px' });
		io.observe(node);
		return () => io.disconnect();
	}

	/**
	 * The filters the list on screen was loaded with. Other filters cross-fade to a new list; the same
	 * filters loaded again (after an edit, say) keep the list, and its rows slide in and out.
	 */
	const shownFilters = $derived.by(() => {
		void history.data;
		return untrack(() => JSON.stringify(filters));
	});

	async function loadOlder() {
		if (!last || loadingOlder) return;
		loadingOlder = true;
		const base = data;
		try {
			const next = await get<History>(`/api/history${query({ ...filters, page: last.page + 1 })}`);
			// The filters or the ledger changed while this was on its way: the page it continues is gone.
			if (base === history.data) older = [...older, next];
		} catch (err) {
			toasts.error(err);
		} finally {
			loadingOlder = false;
		}
	}

	/** The filters live in the address. Typing replaces it, so one search is one step back, not one per letter. */
	function apply(change: Partial<typeof filters>, replace = false) {
		const next = { ...filters, ...change };
		goto(`/history${query(next)}`, { replace, reset: false });
	}

	let q = $state(page.url.searchParams.get('q') ?? '');
	let typing: ReturnType<typeof setTimeout> | undefined;
	// Follow the address (back, forward, a link) unless a search is still waiting to be applied.
	$effect(() => {
		const fromUrl = filters.q;
		if (!typing) q = fromUrl;
	});
	function onSearch() {
		clearTimeout(typing);
		typing = setTimeout(() => {
			typing = undefined;
			if (q !== filters.q) apply({ q }, true);
		}, 300);
	}
</script>

<svelte:head><title>History · Cache</title></svelte:head>

{#if !data}
	<Skeleton cards={[150, 300, 300]} />
{:else}
	<!-- the header is the search: the band holds the one thing History is for, at Home's height -->
	<Habitat class="bh-habitat--page bh-habitat--slim" bounce kind="burrow" mood={data.filtered && !data.count ? 'worried' : 'happy'}>
		<h1 class="sr-only">History</h1>
		<form class="head-search" role="search" onsubmit={(e) => e.preventDefault()}>
			<label class="input input--affix">
				<Icon name="search" size={20} />
				<span class="sr-only">Search</span>
				<input type="search" name="q" bind:value={q} oninput={onSearch} placeholder="Search history" enterkeyhint="search" />
			</label>
		</form>
	</Habitat>

	<div class="filters" role="group" aria-label="Filters">
		<div class="filters__chips">
			<label class="filter" class:is-set={filters.type}>
				<span class="filter__text" aria-hidden="true">{filters.type === 'income' ? 'Income' : filters.type === 'expense' ? 'Expenses' : 'Type'}</span>
				<span class="sr-only">Type</span>
				<select name="type" value={filters.type} onchange={(e) => apply({ type: e.currentTarget.value })}>
					<option value="">All types</option>
					<option value="expense">Expenses</option>
					<option value="income">Income</option>
				</select>
			</label>
			<label class="filter" class:is-set={filters.month}>
				<span class="filter__text" aria-hidden="true">{filters.month ? month(filters.month, 'short') : 'Month'}</span>
				<span class="sr-only">Month</span>
				<select name="month" value={filters.month} onchange={(e) => apply({ month: e.currentTarget.value })}>
					<option value="">All months</option>
					{#each data.months as m (m)}<option value={m}>{month(m)}</option>{/each}
				</select>
			</label>
			<label class="filter filter--grow" class:is-set={filters.category}>
				<span class="filter__text" aria-hidden="true">{data.categories.find((c) => String(c.id) === filters.category)?.name ?? 'Category'}</span>
				<span class="sr-only">Category</span>
				<select name="category" value={filters.category} onchange={(e) => apply({ category: e.currentTarget.value })}>
					<option value="">All categories</option>
					{#each data.categories as c (c.id)}<option value={String(c.id)}>{c.name}{c.archived ? ' (archived)' : ''}</option>{/each}
				</select>
			</label>
		</div>
	</div>

	<div id="results">
		{#if days.length}
			{#key shownFilters}
				<div class="weeks" in:fade={{ duration: 220 }}>
					{#if data.filtered}
						<div class="bh-card results">
							<span>{data.count} found</span>
							<span class="bh-flows">
								{#if data.spent}<span class="bh-flows__out">{signedMoney(data.spent, 'expense')}</span>{/if}
								{#if data.received}<span class="bh-flows__in">{signedMoney(data.received, 'income')}</span>{/if}
							</span>
						</div>
					{/if}
					{#each weeks as w (w.start)}
						{@const name = weekName(w.start)}
						{@const week = flows(w.days.flatMap((d) => d.rows))}
						<section class="bh-card bh-card--group" transition:row animate:flip>
							<div class="bh-card__head">
								<h2 class="bh-card__title">{name ?? weekRange(w.start)}</h2>
								{#if name}<span class="bh-when"><Icon name="calendar" size={14} />{weekRange(w.start)}</span>{/if}
							</div>
							<div class="bh-card__items">
								{#each w.days as d (d.date)}
									{@const total = dayTotal(d.rows)}
									<div class="bh-card bh-card--inner day-card" transition:row animate:flip>
										<h3 class="day">
											<Icon name="calendar" size={16} />{d.date === data.today ? 'Today' : day(d.date)}
											<span class="day__total" class:in-text={total > 0}>{total > 0 ? `+${money(total)}` : money(total)}</span>
										</h3>
										{#each d.rows as txn (txn.id)}<div class="txn" transition:row animate:flip><TransactionRow {txn} /></div>{/each}
									</div>
								{/each}
							</div>
							<div class="bh-card__foot">
								<span>The week</span>
								<span class="bh-flows">
									{#if week.out}<span class="bh-flows__out">{signedMoney(week.out, 'expense')}</span>{/if}
									{#if week.in}<span class="bh-flows__in">{signedMoney(week.in, 'income')}</span>{/if}
								</span>
							</div>
						</section>
					{/each}
				</div>
			{/key}
			{#if last && last.page < last.pages}
				<div class="more" {@attach nearEnd}>
					<button type="button" class="bh-btn bh-btn--secondary bh-btn--sm wn-press" disabled={loadingOlder} onclick={loadOlder}>{loadingOlder ? 'Loading older transactions' : 'Load older transactions'}</button>
				</div>
			{/if}
		{:else if data.filtered}
			<div class="bh-card"><Empty who={null} title="No matches">Gali dug everywhere. Try a shorter word or another month.</Empty></div>
		{:else}
			<div class="bh-card"><Empty who={null} title="Nothing here yet">Tap the plus to add your first expense or income.</Empty></div>
		{/if}
	</div>
{/if}
