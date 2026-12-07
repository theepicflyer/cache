<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A progress ring, watch style: it fills clockwise from the top and a full circle is the goal.
	 * Budgets (mint) fill toward their budget, and spending past it laps round again in tomato on top.
	 * Funds (sky) fill toward their target and stop there.
	 */
	let {
		value,
		size = 72,
		stroke = 8,
		tone = 'budget',
		label,
		children
	}: { value: number; size?: number; stroke?: number; tone?: 'budget' | 'fund'; label?: string; children?: Snippet } = $props();

	const r = $derived((size - stroke) / 2);
	const fill = $derived(Math.max(0, Math.min(1, value)) * 100);
	const over = $derived(tone === 'budget' ? Math.max(0, Math.min(1, value - 1)) * 100 : 0);
</script>

<span class="ring ring--{tone}" class:is-over={over > 0} style="--ring: {size}px" role={label ? 'img' : undefined} aria-label={label}>
	<svg viewBox="0 0 {size} {size}" width={size} height={size} aria-hidden="true">
		<circle class="ring__track" cx={size / 2} cy={size / 2} {r} stroke-width={stroke} />
		{#if fill > 0}<circle class="ring__fill" cx={size / 2} cy={size / 2} {r} stroke-width={stroke} pathLength="100" style="--p: {fill}" />{/if}
		{#if over > 0}<circle class="ring__over" cx={size / 2} cy={size / 2} {r} stroke-width={stroke} pathLength="100" style="--p: {over}" />{/if}
	</svg>
	{#if children}<span class="ring__center">{@render children()}</span>{/if}
</span>
