<script lang="ts">
	import { changes, haptic, post } from 'warren/web';
	import { month, signedMoney, day } from '#lib/format.ts';
	import { entry, toasts } from '#lib/state.svelte.ts';
	import type { Saved, Txn } from '#lib/types.ts';
	import CategoryTile from './CategoryTile.svelte';
	import Icon from './Icon.svelte';

	/**
	 * One transaction in a list. A tap opens it in the entry flow. A pending one (made by a recurring
	 * rule, not yet confirmed) is an ordinary row with an empty circle at its end; tapping the circle
	 * fills it with a tick and confirms the entry so it counts.
	 */
	let { txn, showDate = false }: { txn: Txn; showDate?: boolean } = $props();
	const income = $derived(txn.type === 'income');

	let done = $state(false);
	async function confirm() {
		if (done) return;
		done = true;
		haptic('success');
		try {
			const [res] = await Promise.all([post<Saved>('/api/transactions/confirm', { ids: [txn.id] }), new Promise((r) => setTimeout(r, 450))]);
			changes.changed();
			toasts.show(res.toast, { mood: 'happy' });
		} catch (err) {
			done = false;
			haptic('warning');
			toasts.error(err);
		}
	}
</script>

{#snippet body()}
	<CategoryTile category={txn.category} class={income && txn.category.kind !== 'income' ? 'tile--in' : ''} />
	<span class="spend__text">
		<span class="spend__title">{txn.title}</span>
		<span class="spend__sub">
			<span class="cat-pill">{txn.category.name}</span>
			{#if txn.counts_elsewhere}<span class="bh-tag bh-tag--note">for {month(txn.month, 'short')}</span>{/if}
			{#if txn.recurring_id && !txn.pending}<Icon name="repeat" size={14} label="Recurring" />{/if}
			{#if txn.note}<Icon name="note" size={14} label="Has a note" />{/if}
		</span>
	</span>
	<span class="bh-row__end">
		<span class="spend__amount" class:is-in={income}>{signedMoney(txn.amount, txn.type)}</span>
		{#if showDate}<span class="bh-when"><Icon name="calendar" size={14} />{day(txn.date)}</span>{/if}
	</span>
{/snippet}

{#if txn.pending}
	<div class="spend is-pending">
		<button type="button" class="spend__open wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
		<button type="button" class="tick wn-press" class:is-done={done} aria-pressed={done} onclick={confirm} aria-label="Confirm {txn.title}, {signedMoney(txn.amount, txn.type)}" title="Confirm">
			<Icon name="check" size={16} />
		</button>
	</div>
{:else}
	<button type="button" class="spend wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
{/if}
