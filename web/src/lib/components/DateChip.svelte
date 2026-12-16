<script lang="ts">
	import { day, month } from '#lib/format.ts';

	/**
	 * A day as a small calendar leaf that leads a row: the day of the month over its month ("23 / DEC") or,
	 * in a list already split by week, its weekday ("23 / WED"). Without a date (a paused or ended rule) the
	 * leaf is empty and faded. `blank` keeps the column for the rest of a day's rows.
	 */
	let { date = null, label = 'month', blank = false }: { date?: string | null; label?: 'month' | 'weekday'; blank?: boolean } = $props();
	const weekday = (value: string) => day(value).slice(0, 3);
</script>

{#if blank}
	<span class="date-chip is-blank" aria-hidden="true"></span>
{:else if date}
	<span class="date-chip">
		<span class="date-chip__day" aria-hidden="true">{Number(date.slice(8, 10))}</span>
		<span class="date-chip__label" aria-hidden="true">{label === 'weekday' ? weekday(date) : month(date, 'abbr')}</span>
		<span class="sr-only">{day(date)}</span>
	</span>
{:else}
	<span class="date-chip is-off" aria-hidden="true"><span class="date-chip__day">–</span></span>
{/if}
