<script lang="ts">
	import { changes, haptic, post } from 'warren/web';
	import { month, rowMoney } from '#lib/format.ts';
	import { entry, toasts } from '#lib/state.svelte.ts';
	import type { Saved, Txn } from '#lib/types.ts';
	import CategoryPill from './CategoryPill.svelte';
	import DateChip from './DateChip.svelte';
	import Icon from './Icon.svelte';

	/**
	 * One transaction in a list: its date leads as a calendar leaf, the title is the one loud thing, the
	 * category (icon and name) and small marks sit on a quiet line under it, and the amount stands alone at
	 * the end. `lead` picks the leaf: the day over its month, the day over its weekday (History, the first
	 * row of a day), or an empty column (the rest of that day's rows). A tap opens it in the entry flow. A
	 * pending one (made by a recurring rule, not yet confirmed) has an empty circle at its end; tapping the
	 * circle fills it with a tick and confirms the entry so it counts.
	 */
	let { txn, lead = 'month' }: { txn: Txn; lead?: 'month' | 'weekday' | 'blank' } = $props();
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
	<DateChip date={txn.date} label={lead === 'weekday' ? 'weekday' : 'month'} blank={lead === 'blank'} />
	<span class="spend__text">
		<span class="spend__title">{txn.title}</span>
		<span class="spend__sub">
			<CategoryPill category={txn.category} />
			{#if txn.recurring_id && !txn.pending}<Icon name="repeat" size={12} label="Recurring" />{/if}
			{#if txn.counts_elsewhere}<span class="bh-tag bh-tag--note">for {month(txn.month, 'abbr')}</span>{/if}
		</span>
	</span>
	<span class="spend__amount" class:is-in={income}>{rowMoney(txn.amount, txn.type)}</span>
{/snippet}

{#if txn.pending}
	<div class="spend is-pending">
		<button type="button" class="spend__open wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
		<button type="button" class="tick wn-press" class:is-done={done} aria-pressed={done} onclick={confirm} aria-label="Confirm {txn.title}, {rowMoney(txn.amount, txn.type)}" title="Confirm">
			<Icon name="check" size={16} />
		</button>
	</div>
{:else}
	<button type="button" class="spend wn-press" onclick={() => entry.edit(txn)}>{@render body()}</button>
{/if}
