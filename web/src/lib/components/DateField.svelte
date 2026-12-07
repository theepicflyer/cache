<script lang="ts">
	import { day, monthOf } from '#lib/format.ts';
	import { slide } from 'warren/web';
	import Calendar from './Calendar.svelte';
	import Icon from './Icon.svelte';

	/**
	 * A day in a form, picked on the add flow's calendar rather than the browser's date input: the field
	 * shows the day, and a tap opens the calendar under it. `optional` adds a way back to no day.
	 */
	let {
		id,
		value = $bindable(),
		today,
		optional = false,
		placeholder = 'Pick a day'
	}: { id: string; value: string; today: string; optional?: boolean; placeholder?: string } = $props();

	let open = $state(false);
	let view = $state('');

	function toggle() {
		view = monthOf(value || today);
		open = !open;
	}
	function pick(d: string) {
		value = d;
		open = false;
	}
</script>

<div class="date-field">
	<button type="button" class="input date-field__box wn-press" {id} aria-expanded={open} onclick={toggle}>
		<Icon name="calendar" size={18} />
		<span class="grow" class:muted={!value}>{value ? day(value) : placeholder}</span>
		<Icon name="chevron-down" size={18} />
	</button>
	{#if open}
		<div class="date-field__pop" transition:slide>
			<Calendar value={value} {today} bind:view onpick={pick} />
			{#if optional && value}<button type="button" class="bh-btn bh-btn--ghost bh-btn--sm wn-press" onclick={() => pick('')}>Clear the day</button>{/if}
		</div>
	{/if}
</div>
