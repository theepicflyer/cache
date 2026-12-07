<script lang="ts">
	import Back from '#lib/components/Back.svelte';
	import CategoryTile from '#lib/components/CategoryTile.svelte';
	import Empty from '#lib/components/Empty.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Fact from '#lib/components/Fact.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import { day, signedMoney } from '#lib/format.ts';
	import { loaded } from 'warren/web';
	import type { RecurringList } from '#lib/types.ts';

	const list = loaded<RecurringList>(() => '/api/recurring');
	const data = $derived(list.data);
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
			<div class="bh-card__head">
				<div class="bh-card__heading">
					<h2 class="bh-card__title section-title" id="rules-title">Repeating entries</h2>
					<p class="bh-card__sub">Each one adds a transaction on its date. Edits change every entry still to come; entries already added stay as they are.</p>
				</div>
			</div>
			{#each data.rules as r (r.id)}
				<a class="spend wn-press" href="/recurring/{r.id}">
					<CategoryTile category={r.category} class={r.paused || !r.next ? 'tile--off' : ''} />
					<span class="spend__text">
						<span class="spend__title">{r.title}</span>
						<span class="spend__sub">
							<span class="cat-pill">{r.category.name}</span>
							<span class="spend__freq"><Icon name="repeat" size={14} />{r.frequency}</span>
							{#if r.month_offset}<span class="bh-tag bh-tag--note">for the month before</span>{/if}
						</span>
					</span>
					<span class="bh-row__end">
						<span class="spend__amount" class:is-in={r.type === 'income'}>{signedMoney(r.amount, r.type)}</span>
						{#if r.paused}<span class="bh-tag">Paused</span>{:else if r.next}<span class="bh-when"><Icon name="calendar" size={14} />{day(r.next)}</span>{:else}<span class="bh-tag">Ended</span>{/if}
					</span>
				</a>
			{:else}
				<Empty who={null} title="Nothing recurring yet">Add rent, bills, subscriptions or pay once and they appear on their own.</Empty>
			{/each}
			<div class="bh-card__tray"><a class="bh-btn bh-btn--secondary bh-btn--sm wn-press" href="/recurring/new"><Icon name="plus" size={18} /> Add recurring</a></div>
		</section>
	</div>
{/if}
