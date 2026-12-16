<script lang="ts">
	import { goto } from '$app/navigation';
	import { ApiError, changes, del, get, haptic, patch, post, query } from 'warren/web';
	import { day, plural } from '#lib/format.ts';
	import { toasts } from '#lib/state.svelte.ts';
	import type { Category, EntryData, Rule, Saved, TxnType, Unit } from '#lib/types.ts';
	import { onMount } from 'svelte';
	import { Habitat } from 'warren/burrow';
	import Back from './Back.svelte';
	import DateField from './DateField.svelte';
	import Icon from './Icon.svelte';

	/** Add a recurring rule, or edit `rule`. */
	let { rule = null }: { rule?: Rule | null } = $props();

	const UNITS: Unit[] = ['week', 'month', 'year'];

	// The form starts from the rule once; later reloads of the rule must not overwrite what is being typed.
	const start = (() => rule)();
	let type = $state<TxnType>(start?.type ?? 'expense');
	let title = $state(start?.title ?? '');
	let amount = $state(start ? (start.amount / 100).toFixed(2) : '');
	let category = $state(start ? String(start.category_id) : '');
	let every = $state(start?.every ?? 1);
	let unit = $state<Unit>(start?.unit ?? 'month');
	let monthOffset = $state(String(start?.month_offset ?? 0));
	let autoConfirm = $state(start?.auto_confirm ? 'auto' : 'each');
	let startDate = $state(start?.start_date ?? '');
	let endDate = $state(start?.end_date ?? '');
	let note = $state(start?.note ?? '');

	let cats = $state<Category[]>([]);
	let today = $state(new Date().toISOString().slice(0, 10));
	let errors = $state<Record<string, string>>({});
	let formError = $state('');
	let busy = $state(false);

	onMount(async () => {
		try {
			const entry = await get<EntryData>('/api/entry');
			const list = entry.cats;
			// An archived category is not offered for new rules, but a rule already in one keeps it.
			if (start && !list.some((c) => c.id === start.category_id)) list.push(start.category);
			cats = list.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
			today = entry.today;
			if (!startDate) startDate = entry.today;
		} catch (err) {
			toasts.error(err);
		}
	});


	async function done(res: Saved) {
		haptic('success');
		toasts.show(res.created ? `${res.toast}. ${plural(res.created, 'entry', 'entries')} added.` : res.toast);
		// Leave first: announcing the change while this page is up reloads a rule that may be deleted.
		await goto('/recurring');
		changes.changed();
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		errors = {};
		formError = '';
		const payload = {
			type,
			title,
			amount,
			category: category ? Number(category) : null,
			note,
			every: Number(every) || 1,
			unit,
			start_date: startDate,
			end_date: endDate || null,
			month_offset: Number(monthOffset),
			auto_confirm: autoConfirm === 'auto'
		};
		try {
			await done(rule ? await patch(`/api/recurring/${rule.id}`, payload) : await post('/api/recurring', payload));
		} catch (err) {
			if (err instanceof ApiError && Object.keys(err.errors).length) errors = err.errors;
			else if (err instanceof ApiError && err.status === 400) formError = err.message;
			else toasts.error(err);
		} finally {
			busy = false;
		}
	}

	async function act(run: () => Promise<Saved>) {
		busy = true;
		try {
			await done(await run());
		} catch (err) {
			toasts.error(err);
		} finally {
			busy = false;
		}
	}
</script>

<Habitat class="bh-habitat--page" bounce kind="river" mood="busy">
	<Back href="/recurring" label="Recurring" />
	<h1 class="page-title">{rule ? rule.title : 'New recurring'}</h1>
	{#if rule}
		<div class="bh-facts">
			{#if rule.paused}<span class="bh-tag">Paused</span>{:else if rule.next}<span class="bh-tag"><Icon name="calendar" size={14} />Next {day(rule.next)}</span>{:else}<span class="bh-tag">Ended</span>{/if}
		</div>
	{/if}
</Habitat>

<form class="bh-card form-grid" onsubmit={save} novalidate>
	<div class="bh-card__heading">
		<h2 class="bh-card__title section-title">{rule ? 'Details' : 'What repeats'}</h2>
		<p class="bh-card__sub">
			{rule
				? 'Changes apply to entries still to come.'
				: 'It adds a transaction on each date. A first date in the past adds the entries up to today.'}
		</p>
	</div>
	{#if formError}<p class="form-error">{formError}</p>{/if}
	<div class="form-grid form-grid--2">
		<div class="field span-2">
			<span class="field__label">Type</span>
			<div class="bh-seg" role="radiogroup" aria-label="Type">
				<label><input type="radio" name="type" value="expense" bind:group={type} /><span class="bh-seg__opt">Expense</span></label>
				<label><input type="radio" name="type" value="income" bind:group={type} /><span class="bh-seg__opt">Income</span></label>
			</div>
		</div>
		<div class="field span-2" class:has-error={errors.title}>
			<label for="id_title">Title</label>
			<input class="input" id="id_title" name="title" bind:value={title} maxlength="200" required placeholder="e.g. Rent" />
			{#if errors.title}<span class="field__error">{errors.title}</span>{/if}
		</div>
		<div class="field" class:has-error={errors.amount}>
			<label for="id_amount">Amount</label>
			<span class="input input--affix">$<input id="id_amount" name="amount" inputmode="decimal" bind:value={amount} required /></span>
			{#if errors.amount}<span class="field__error">{errors.amount}</span>{/if}
		</div>
		<div class="field" class:has-error={errors.category}>
			<label for="id_category">Category</label>
			<select class="select" id="id_category" name="category" bind:value={category} required>
				<option value="">Pick a category</option>
				{#each cats as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
			</select>
			{#if errors.category}<span class="field__error">{errors.category}</span>{/if}
		</div>
		<div class="field" class:has-error={errors.every}>
			<label for="id_every">Repeats every</label>
			<div class="row">
				<input class="input" style="width:80px" type="number" min="1" max="52" id="id_every" name="every" bind:value={every} />
				<select class="select grow" name="unit" aria-label="Unit" bind:value={unit}>
					{#each UNITS as u (u)}<option value={u}>{Number(every) === 1 ? u : `${u}s`}</option>{/each}
				</select>
			</div>
			{#if errors.every}<span class="field__error">{errors.every}</span>{/if}
		</div>
		<div class="field">
			<label for="id_month_offset">Counts toward</label>
			<select class="select" id="id_month_offset" name="month_offset" bind:value={monthOffset}>
				<option value="0">The month of its date</option>
				<option value="-1">The month before (a bill for last month)</option>
			</select>
		</div>
		<div class="field" class:has-error={errors.start_date}>
			<label for="id_start_date">First date</label>
			<DateField id="id_start_date" bind:value={startDate} {today} />
			{#if errors.start_date}<span class="field__error">{errors.start_date}</span>{/if}
		</div>
		<div class="field" class:has-error={errors.end_date}>
			<label for="id_end_date">Last date</label>
			<DateField id="id_end_date" bind:value={endDate} {today} optional placeholder="None, it keeps going" />
			{#if errors.end_date}<span class="field__error">{errors.end_date}</span>{/if}
		</div>
		<div class="field span-2">
			<span class="field__label">Confirm</span>
			<div class="bh-seg" role="radiogroup" aria-label="Confirm">
				<label><input type="radio" name="auto_confirm" value="each" bind:group={autoConfirm} /><span class="bh-seg__opt">Each time</span></label>
				<label><input type="radio" name="auto_confirm" value="auto" bind:group={autoConfirm} /><span class="bh-seg__opt">Automatically</span></label>
			</div>
		</div>
		<div class="field span-2">
			<label for="id_note">Note</label>
			<textarea class="textarea" id="id_note" name="note" rows="2" bind:value={note}></textarea>
		</div>
	</div>
	<!-- the form's own actions, in its tray; what else can be done to the rule is a card of its own below -->
	<div class="bh-card__tray">
		<button class="bh-btn bh-btn--primary wn-press" type="submit" disabled={busy}>{rule ? 'Save changes' : 'Add recurring'}</button>
		<a class="bh-btn bh-btn--ghost wn-press" href="/recurring">Cancel</a>
	</div>
</form>

{#if rule}
	{@const id = rule.id}
	<section class="bh-card card-after" aria-label="More for this recurring">
		<div class="list list--flat">
			<button class="setting wn-press" type="button" disabled={busy} onclick={() => act(() => post(`/api/recurring/${id}/toggle`))}>
				<Icon name={rule.paused ? 'play' : 'pause'} size={20} />
				<span class="setting__text">
					<span class="setting__title">{rule.paused ? 'Resume' : 'Pause'}</span>
				</span>
			</button>
			<a class="setting wn-press" href="/history{query({ q: rule.title })}">
				<Icon name="search" size={20} />
				<span class="setting__text">
					<span class="setting__title">Past entries</span>
				</span>
				<Icon name="chevron-right" size={20} />
			</a>
			<button class="setting setting--danger wn-press" type="button" disabled={busy} onclick={() => act(() => del(`/api/recurring/${id}`))}>
				<Icon name="trash" size={20} />
				<span class="setting__text">
					<span class="setting__title">Delete</span>
				</span>
			</button>
		</div>
	</section>
{/if}
