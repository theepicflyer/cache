<script lang="ts">
	import type { Category } from '#lib/types.ts';
	import CategoryGlyph from './CategoryGlyph.svelte';

	/** A category on a row's quiet line: its icon and name on a sky pebble. */
	let { category }: { category: Pick<Category, 'name' | 'kind' | 'display_icon'> } = $props();
</script>

<span class="cat-pill"><CategoryGlyph {category} size={12} />{category.name}</span>
