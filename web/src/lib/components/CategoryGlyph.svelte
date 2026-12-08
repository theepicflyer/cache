<script lang="ts">
	import type { Category } from '#lib/types.ts';
	import { Trace } from 'warren/burrow';
	import CategoryIcon from './CategoryIcon.svelte';

	/** A category's icon without its tile, for inside a ring: its icon, else an acorn for a fund, else its first letter. */
	let { category, size = 22 }: { category: Pick<Category, 'name' | 'kind' | 'display_icon'>; size?: number } = $props();
</script>

{#if category.display_icon}
	<CategoryIcon name={category.display_icon} {size} />
{:else if category.kind === 'fund'}
	<Trace name="acorn" size={size + 2} />
{:else}
	<span class="glyph-letter" style:font-size="{Math.round(size * 0.8)}px" aria-hidden="true">{(category.name.slice(0, 1) || '?').toUpperCase()}</span>
{/if}
