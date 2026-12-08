<script lang="ts" module>
	const shapes = new Map<string, string>();

	/**
	 * The ring's path, starting at the top and running clockwise, so a full trace (pathLength 100)
	 * ends where it began. Budgets are a flower of eight petals; funds a plain circle.
	 */
	function outline(flower: boolean, size: number, stroke: number): string {
		const key = `${flower}:${size}:${stroke}`;
		let d = shapes.get(key);
		if (d) return d;
		const c = size / 2;
		const wave = flower ? size * 0.045 : 0;
		const r = c - stroke / 2 - wave;
		if (!flower) d = `M${c} ${c - r} A${r} ${r} 0 0 1 ${c} ${c + r} A${r} ${r} 0 0 1 ${c} ${c - r} Z`;
		else {
			const steps = 144;
			const points: string[] = [];
			for (let i = 0; i < steps; i++) {
				const t = -Math.PI / 2 + (i / steps) * Math.PI * 2;
				const rr = r + wave * Math.cos(8 * (t + Math.PI / 2));
				points.push(`${(c + rr * Math.cos(t)).toFixed(1)} ${(c + rr * Math.sin(t)).toFixed(1)}`);
			}
			d = `M${points.join('L')}Z`;
		}
		shapes.set(key, d);
		return d;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A progress ring, watch style: it fills clockwise from the top and a full trace is the goal.
	 * Budgets are a mint flower that fills toward the budget, and spending past it laps round again in
	 * tomato on top. Funds are a sky circle that fills toward the target and stops there.
	 */
	let {
		value,
		size = 72,
		stroke = 8,
		tone = 'budget',
		label,
		children
	}: { value: number; size?: number; stroke?: number; tone?: 'budget' | 'fund'; label?: string; children?: Snippet } = $props();

	const d = $derived(outline(tone === 'budget', size, stroke));
	const fill = $derived(Math.max(0, Math.min(1, value)) * 100);
	const over = $derived(tone === 'budget' ? Math.max(0, Math.min(1, value - 1)) * 100 : 0);
</script>

<span class="ring ring--{tone}" class:is-over={over > 0} style="--ring: {size}px" role={label ? 'img' : undefined} aria-label={label}>
	<svg viewBox="0 0 {size} {size}" width={size} height={size} aria-hidden="true">
		<path class="ring__track" {d} stroke-width={stroke} />
		{#if fill > 0}<path class="ring__fill" {d} stroke-width={stroke} pathLength="100" style="--p: {fill}" />{/if}
		{#if over > 0}<path class="ring__over" {d} stroke-width={stroke} pathLength="100" style="--p: {over}" />{/if}
	</svg>
	{#if children}<span class="ring__center">{@render children()}</span>{/if}
</span>
