<script lang="ts" module>
	import type { Kind } from '#lib/types.ts';

	/** The category form as typed: amounts are text such as "250", months YYYY-MM. */
	export interface CategoryValues {
		name: string;
		kind: Kind;
		icon: string;
		amount: string;
		from_month: string;
		opening_balance: string;
		target: string;
		archived: boolean;
	}

	/** Fields the form shows its own message under; any other message goes above the form. */
	export const FIELDS = ['name', 'icon', 'amount', 'opening_balance', 'target'];

	/** Each kind in a few words, under its option of the switch. */
	const KINDS: { kind: Kind; name: string; help: string }[] = [
		{ kind: 'budget', name: 'Budget', help: 'Spend up to a set amount each month' },
		{ kind: 'fund', name: 'Sinking fund', help: 'Save a set amount, spend it later' },
		{ kind: 'income', name: 'Income', help: 'Money coming in, such as pay' }
	];
</script>

<script lang="ts">
	import { smoothDetails } from '#lib/motion.svelte.ts';
	import Icon from './Icon.svelte';
	import IconPicker from './IconPicker.svelte';

	/**
	 * The fields shared by the new-category form and a category's edit page. Put it inside a `<form>`.
	 * Only the fields that apply to the kind show: income has no monthly amount, and only a fund has an
	 * opening balance and a target. Editing, the kind is out of the way under "Change kind" at the end.
	 * `errors` are the per-field messages of a refused save.
	 */
	let { values = $bindable(), errors = {}, editing = false }: { values: CategoryValues; errors?: Record<string, string>; editing?: boolean } = $props();
	const other = $derived(
		Object.entries(errors)
			.filter(([field]) => !FIELDS.includes(field))
			.map(([, message]) => message)
	);
</script>

{#snippet kindField()}
	<div class="field">
		<span class="field__label" id="kind-label">Kind</span>
		<div class="bh-seg" role="radiogroup" aria-labelledby="kind-label">
			{#each KINDS as k (k.kind)}
				<label><input type="radio" name="kind" value={k.kind} bind:group={values.kind} aria-describedby="kind-help-{k.kind}" /><span class="bh-seg__opt">{k.name}</span></label>
			{/each}
		</div>
		<div class="kind-help">
			{#each KINDS as k (k.kind)}<span id="kind-help-{k.kind}" class:is-on={values.kind === k.kind}>{k.help}</span>{/each}
		</div>
	</div>
{/snippet}

{#if other.length}<p class="form-error">{other.join(' ')}</p>{/if}
<div class="field" class:has-error={errors.name}>
	<label for="id_name">Name</label>
	<input class="input" id="id_name" name="name" bind:value={values.name} maxlength="80" required />
	{#if errors.name}<span class="field__error">{errors.name}</span>{/if}
</div>
{#if !editing}{@render kindField()}{/if}
<IconPicker bind:value={values.icon} name={values.name} kind={values.kind} error={errors.icon} />
{#if values.kind !== 'income'}
	<div class="form-grid form-grid--2">
		<div class="field" class:has-error={errors.amount}>
			<label for="id_amount">{values.kind === 'fund' ? 'Monthly top-up' : 'Monthly budget'}</label>
			<span class="input input--affix">$<input id="id_amount" name="amount" inputmode="decimal" bind:value={values.amount} placeholder="0.00" /></span>
			{#if errors.amount}<span class="field__error">{errors.amount}</span>{/if}
		</div>
		<div class="field">
			<label for="id_from_month">Starting</label>
			<input class="input" type="month" id="id_from_month" name="from_month" bind:value={values.from_month} />
			<span class="field__hint">Earlier months keep their amount.</span>
		</div>
		{#if values.kind === 'fund'}
			<div class="field" class:has-error={errors.opening_balance}>
				<label for="id_opening_balance">Opening balance</label>
				<span class="input input--affix">$<input id="id_opening_balance" name="opening_balance" inputmode="decimal" bind:value={values.opening_balance} /></span>
				<span class="field__hint">What the fund held before its first top-up.</span>
				{#if errors.opening_balance}<span class="field__error">{errors.opening_balance}</span>{/if}
			</div>
			<div class="field" class:has-error={errors.target}>
				<label for="id_target">Target</label>
				<span class="input input--affix">$<input id="id_target" name="target" inputmode="decimal" bind:value={values.target} placeholder="Optional" /></span>
				<span class="field__hint">What it's saving up to.</span>
				{#if errors.target}<span class="field__error">{errors.target}</span>{/if}
			</div>
		{/if}
	</div>
{/if}
{#if editing}
	<label class="check"><input type="checkbox" name="archived" bind:checked={values.archived} /> Archived (hidden when adding)</label>
	<details class="disclosure disclosure--ruled" {@attach smoothDetails}>
		<summary>Change kind <Icon name="chevron-down" size={20} /></summary>
		<div class="disclosure__body">{@render kindField()}</div>
	</details>
{/if}
