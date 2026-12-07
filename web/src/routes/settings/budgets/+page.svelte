<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ApiError, changes, haptic, loaded, put, query } from 'warren/web';
	import Back from '#lib/components/Back.svelte';
	import CategoryTile from '#lib/components/CategoryTile.svelte';
	import { Habitat } from 'warren/burrow';
	import Skeleton from '#lib/components/Skeleton.svelte';
	import { month } from '#lib/format.ts';
	import { toasts } from '#lib/state.svelte.ts';
	import type { Budgets, Saved } from '#lib/types.ts';

	const budgets = loaded<Budgets>(() => `/api/budgets${query({ from_month: page.url.searchParams.get('from_month') })}`);
	const data = $derived(budgets.data);

	let amounts = $state<Record<string, string>>({});
	let errors = $state<Record<string, string>>({});
	let saving = $state(false);

	// Fill the inputs with the amounts in force for the chosen month whenever they (re)load.
	$effect(() => {
		if (!data) return;
		amounts = Object.fromEntries(data.rows.map((r) => [String(r.category.id), (r.amount / 100).toFixed(2)]));
		errors = {};
	});

	function pickMonth(value: string) {
		goto(`/settings/budgets${query({ from_month: value })}`, { replace: true });
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!data) return;
		saving = true;
		try {
			const res = await put<Saved>('/api/budgets', { from_month: data.from_month, amounts });
			haptic('success');
			toasts.show(res.toast);
			changes.changed();
			await goto('/settings');
		} catch (err) {
			if (err instanceof ApiError && Object.keys(err.errors).length) errors = err.errors;
			else toasts.error(err);
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head><title>Edit amounts · Cache</title></svelte:head>

<Habitat class="bh-habitat--page" bounce kind="river" mood="busy">
	<Back href="/settings" label="Settings" />
	<h1 class="page-title">Monthly amounts</h1>
	<p class="bh-habitat__sub">Budgets and fund top-ups</p>
</Habitat>

{#if !data}
	<Skeleton habitat={false} cards={[480]} />
{:else}
	<form class="bh-card form-grid amounts-form" onsubmit={save} novalidate>
		<div class="bh-card__heading">
			<h2 class="bh-card__title section-title">Amounts</h2>
			<p class="bh-card__sub">Changes apply from the month you pick on. Earlier months keep the amounts they had, so past trends don't move.</p>
		</div>
		<div class="field">
			<label for="from_month">Apply from</label>
			<select class="select" id="from_month" name="from_month" value={data.from_month} onchange={(e) => pickMonth(e.currentTarget.value)}>
				{#each data.month_choices as m (m)}<option value={m}>{month(m)}</option>{/each}
			</select>
		</div>
		<div class="amount-rows">
			{#each data.rows as r (r.category.id)}
				{@const key = String(r.category.id)}
				<label class="amount-row" class:has-error={errors[key]}>
					<span class="row">
						<CategoryTile category={r.category} />
						<span class="setting__text">
							<span class="setting__title">{r.category.name}</span>
							<span class="setting__sub">{r.category.kind === 'fund' ? 'Fund top-up' : 'Budget'}</span>
							{#if errors[key]}<span class="field__error">{errors[key]}</span>{/if}
						</span>
					</span>
					<span class="input input--affix">$<input name="amount_{key}" inputmode="decimal" bind:value={amounts[key]} /></span>
				</label>
			{/each}
		</div>
		<!-- Save stays in reach: the tray sticks above the bottom nav while the rows scroll under it. -->
		<div class="bh-card__tray save-bar">
			<a class="bh-btn bh-btn--ghost wn-press" href="/settings">Cancel</a>
			<button class="bh-btn bh-btn--primary wn-press" type="submit" disabled={saving}>Save amounts</button>
		</div>
	</form>
{/if}
