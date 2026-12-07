<script lang="ts">
	import { calendarDays } from '#lib/entry/dates.ts';
	import { addMonths, month as monthText, monthOf } from '#lib/format.ts';
	import Icon from './Icon.svelte';

	/**
	 * A month of days to pick one from, Sunday first: the add flow's calendar, drawn with its classes.
	 * `view` is the month on show (YYYY-MM); `value` the picked day, `today` ringed.
	 */
	let { value, today, view = $bindable(), onpick }: { value: string; today: string; view: string; onpick: (day: string) => void } = $props();
</script>

<div class="entry__cal">
	<div class="entry__cal-head">
		<button type="button" class="entry__icon" aria-label="Previous month" onclick={() => (view = addMonths(view, -1))}><Icon name="chevron-left" size={20} /></button>
		<span>{monthText(view)}</span>
		<button type="button" class="entry__icon" aria-label="Next month" onclick={() => (view = addMonths(view, 1))}><Icon name="chevron-right" size={20} /></button>
	</div>
	<div class="entry__cal-grid">
		{#each ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as d, i (i)}<span class="entry__cal-dow">{d}</span>{/each}
		{#each calendarDays(view) as d (d)}
			<button type="button" class="entry__day" class:is-out={monthOf(d) !== view} class:is-on={d === value} class:is-today={d === today} aria-pressed={d === value} onclick={() => onpick(d)}
				>{Number(d.slice(8))}</button
			>
		{/each}
	</div>
</div>
