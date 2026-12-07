<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ApiError, changes, del, haptic, loaded, patch } from 'warren/web';
	import Back from '#lib/components/Back.svelte';
	import CategoryForm, { type CategoryValues } from '#lib/components/CategoryForm.svelte';
	import { Habitat } from 'warren/burrow';
	import Icon from '#lib/components/Icon.svelte';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import { money, month } from '#lib/format.ts';
	import { toasts } from '#lib/state.svelte.ts';
	import type { CategoryDetail } from '#lib/types.ts';

	/** A category's settings, a screen in from the category itself. */
	const detail = loaded<CategoryDetail>(() => `/api/categories/${page.params.id}`);
	const data = $derived(detail.data);
	const cat = $derived(data?.category);
	const noun = $derived(cat?.kind === 'fund' ? 'fund' : 'category');

	/** Decimal text as the old form showed it ("700.00"), so a saved amount reads the same. */
	const decimal = (cents: number | null) => (cents === null ? '' : (cents / 100).toFixed(2));

	let values = $state<CategoryValues | null>(null);
	let errors = $state<Record<string, string>>({});
	let saving = $state(false);

	// The form starts from what is saved each time the category loads.
	$effect(() => {
		if (!data) return;
		const c = data.category;
		values = {
			name: c.name,
			kind: c.kind,
			icon: c.icon,
			amount: decimal(data.amount_now),
			from_month: data.this_month.slice(0, 7),
			opening_balance: decimal(c.opening_balance),
			target: decimal(c.target),
			archived: c.archived
		};
		errors = {};
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!values || !cat) return;
		saving = true;
		try {
			const res = await patch<{ toast: string }>(`/api/categories/${cat.id}`, values);
			haptic('success');
			toasts.show(res.toast);
			changes.changed();
			await goto(`/categories/${cat.id}`, { replaceState: true });
		} catch (err) {
			if (err instanceof ApiError && Object.keys(err.errors).length) errors = err.errors;
			else toasts.error(err);
		} finally {
			saving = false;
		}
	}

	async function removeAmount(id: number) {
		try {
			const res = await del<{ toast: string }>(`/api/amounts/${id}`);
			haptic('warning');
			toasts.show(res.toast);
			changes.changed();
		} catch (err) {
			toasts.error(err);
		}
	}

	async function remove() {
		if (!cat) return;
		try {
			const res = await del<{ toast: string; result: 'archived' | 'deleted' }>(`/api/categories/${cat.id}`);
			haptic('warning');
			if (res.result === 'archived') {
				changes.changed();
				// Archiving instead of deleting is a heads-up, so it is Kayu's worried toast.
				toasts.show(res.toast, { who: 'kayu', mood: 'worried' });
			} else {
				// Leave first: reloading this page now would ask for a category that no longer exists.
				await goto('/settings');
				changes.changed();
				toasts.show(res.toast);
			}
		} catch (err) {
			toasts.error(err);
		}
	}
</script>

<svelte:head><title>Edit {cat?.name ?? 'category'} · Cache</title></svelte:head>

{#if !data || !cat || !values}
	<Skeleton cards={[480]} />
{:else}
	<Habitat class="bh-habitat--page" bounce kind="river" mood="busy">
		<Back href="/categories/{cat.id}" label={cat.name} />
		<h1 class="page-title">Edit {noun}</h1>
	</Habitat>

	<div class="stack">
		<form class="bh-card form-grid" onsubmit={save}>
			<CategoryForm bind:values {errors} editing />
			<div class="actions actions--end">
				<a class="bh-btn bh-btn--ghost wn-press" href="/categories/{cat.id}">Cancel</a>
				<button class="bh-btn bh-btn--primary wn-press" type="submit" disabled={saving}>Save {noun}</button>
			</div>
			<div class="bh-card__tray">
				<button class="bh-btn bh-btn--ghost bh-btn--sm bh-btn--danger wn-press" type="button" onclick={remove}
					><Icon name="trash" size={18} /> {data.recent.length ? 'Archive' : 'Delete'} {cat.name}</button
				>
			</div>
		</form>

		{#if cat.kind !== 'income' && data.amounts.length}
			<section class="bh-card" aria-labelledby="amounts-title">
				<div class="bh-card__head">
					<div class="bh-card__heading">
						<h2 class="bh-card__title section-title" id="amounts-title">Amount history</h2>
						<p class="bh-card__sub">Each amount applies from its month on; earlier months keep theirs.</p>
					</div>
				</div>
				<div class="list list--flat">
					{#each data.amounts as row (row.id)}
						<div class="setting">
							<span class="grow"><span class="bh-when"><Icon name="calendar" size={14} />From {month(row.start_month, 'short')}</span></span>
							<span class="bh-row__end"><span class="setting__value">{money(row.amount)}</span><span class="bh-row__detail">a month</span></span>
							{#if data.amounts.length > 1}
								<button type="button" class="bh-btn bh-btn--ghost bh-btn--sm bh-btn--icon wn-press" aria-label="Remove this change" onclick={() => removeAmount(row.id)}><Icon name="x" size={16} /></button>
							{/if}
						</div>
					{/each}
				</div>
			</section>
		{/if}
	</div>
{/if}
