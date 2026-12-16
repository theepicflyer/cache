<script lang="ts">
	import { changes, haptic, post } from 'warren/web';
	import { month, signedMoney, day } from '#lib/format.ts';
	import { entry, toasts } from '#lib/state.svelte.ts';
	import type { Saved, Txn } from '#lib/types.ts';
	import CategoryTile from './CategoryTile.svelte';
	import Icon from './Icon.svelte';

	/**
	 * One transaction in a list. A tap opens it in the entry flow. A pending one (made by a recurring
	 * rule, not yet confirmed) is marked, and the tick beside it confirms it so it counts.
	 */
	let { txn, showDate = false }: { txn: Txn; showDate?: boolean } = $props();
	const income = $derived(txn.type === 'income');

	let busy = $state(false);
	async function confirm() {
		if (busy) return;
		busy = true;
		try {
			const res = await post<Saved>('/api/transactions/confirm', { ids: [txn.id] });
			haptic('success');
			changes.changed();
			toasts.show(res.toast, { mood: 'happy' });
		} catch (err) {
			haptic('warning');
			toasts.error(err);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet body()}
	<CategoryTile category={txn.category} class={income && txn.category.kind !== 'income' ? 'tile--in' : ''} />
	<span class="spend__text">
		<span class="spend__title">{txn.title}</span>
		<span class="spend__sub">
			<span class="cat-pill">{txn.category.name}</span>
			{#if txn.pending}<span class="bh-tag bh-tag--note">To confirm</span>{/if}
			{#if txn.counts_elsewhere}<span class="bh-tag bh-tag--note">for {month(txn.month, 'short')}</span>{/if}
			{#if txn.recurring_id}<Icon name="repeat" size={14} label="Recurring" />{/if}
			{#if txn.note}<Icon name="note" size={14} label="Has a note" />{/if}
		</span>
	</span>
	<span class="bh-row__end">
		<span class="spend__amount" class:is-in={income} class:is-pending={txn.pending}>{signedMoney(txn.amount, txn.type)}</span>
		{#if showDate}<span class="bh-when"><Icon name="calendar" size={14} />{day(txn.date)}</span>{/if}
	</span>
{/snippet}

{#if txn.pending}
	<div class="spend is-pending">
		<button type="button" class="spend__open wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
		<button type="button" class="tick wn-press" disabled={busy} onclick={confirm} aria-label="Confirm {txn.title}, {signedMoney(txn.amount, txn.type)}" title="Confirm">
			<Icon name="check" size={20} />
		</button>
	</div>
{:else}
	<button type="button" class="spend wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
{/if}
