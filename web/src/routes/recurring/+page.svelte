<script lang="ts">
	import Back from '#lib/components/Back.svelte';
	import CategoryPill from '#lib/components/CategoryPill.svelte';
	import DateChip from '#lib/components/DateChip.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Fact from '#lib/components/Fact.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import { addMonths, month, monthOf, rowMoney, signedMoney } from '#lib/format.ts';
	import { loaded } from 'warren/web';
	import type { RecurringList, Rule } from '#lib/types.ts';

	const list = loaded<RecurringList>(() => '/api/recurring');
	const data = $derived(list.data);

	/** Roughly how many days apart a rule's entries are, to order the groups from most to least often. */
	const DAYS = { week: 7, month: 30, year: 365 };
	/** The rules by how often they repeat; in each group, the next one due first, paused and ended ones last. */
	const groups = $derived.by(() => {
		const byFreq = new Map<string, Rule[]>();
		for (const r of data?.rules ?? []) byFreq.set(r.frequency, [...(byFreq.get(r.frequency) ?? []), r]);
		const due = (r: Rule) => (r.paused || !r.next ? '9' : r.next);
		return [...byFreq.values()]
			.sort((a, b) => a[0].every * DAYS[a[0].unit] - b[0].every * DAYS[b[0].unit])
			.map((rules) => ({ label: rules[0].frequency, rules: rules.sort((a, b) => due(a).localeCompare(due(b)) || a.title.localeCompare(b.title)) }));
	});
</script>

<svelte:head><title>Recurring · Cache</title></svelte:head>

{#if !data}
	<Skeleton cards={[60, 360]} />
{:else}
	<Habitat class="bh-habitat--page" bounce kind="river" mood="happy">
		<Back href="/settings" label="Settings" />
		<h1 class="page-title">Recurring</h1>
		<div class="bh-facts">
			<Fact value={signedMoney(data.monthly_out, 'expense')} tone="out" after="a month" />
			{#if data.monthly_in}<Fact value={signedMoney(data.monthly_in, 'income')} tone="in" after="a month" />{/if}
		</div>
	</Habitat>
	<div class="stack">
		<section class="bh-card" aria-labelledby="rules-title">
			<h2 class="sr-only" id="rules-title">Repeating entries</h2>
			{#each groups as g (g.label)}
				<h3 class="list-head"><span>{g.label}</span><span class="list-head__count">{g.rules.length === 1 ? '1 rule' : `${g.rules.length} rules`}</span></h3>
				{#each g.rules as r (r.id)}
					{@const off = r.paused || !r.next}
					<a class="spend wn-press" href="/recurring/{r.id}">
						<DateChip date={off ? null : r.next} />
						<span class="spend__text">
							<span class="spend__title">{r.title}</span>
							<span class="spend__sub">
								<CategoryPill category={r.category} />
								{#if r.paused}<span class="bh-tag">Paused</span>{:else if !r.next}<span class="bh-tag">Ended</span>{:else if r.month_offset}<span class="bh-tag bh-tag--note">for {month(addMonths(monthOf(r.next), r.month_offset), 'abbr')}</span>{/if}
							</span>
						</span>
						<span class="spend__amount" class:is-in={r.type === 'income'}>{rowMoney(r.amount, r.type)}</span>
					</a>
				{/each}
			{:else}
				<Empty who={null} title="Nothing recurring yet">Add rent, bills, subscriptions or pay once and they appear on their own.</Empty>
			{/each}
			{#if groups.length}<p class="bh-card__foot">Dates are the next entry. Edits change entries still to come.</p>{/if}
			<div class="bh-card__tray"><a class="bh-btn bh-btn--secondary bh-btn--sm wn-press" href="/recurring/new"><Icon name="plus" size={18} /> Add recurring</a></div>
		</section>
	</div>
{/if}
