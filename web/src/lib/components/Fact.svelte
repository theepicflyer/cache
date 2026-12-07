<script lang="ts">
	import type { IconName } from '#lib/icons.ts';
	import Icon from './Icon.svelte';

	/**
	 * An amount as a short fact: the amount a size up, on a soft hand-drawn pebble, with the words round it quieter.
	 * `tone` follows the money: `in` is mint (money in, a top-up, a target reached), `out` is tomato (money out).
	 * Without one the pebble is sunny, for amounts that aren't a flow (a budget, a share of a target).
	 * Words alone (a kind, a status, a note) stay tags.
	 */
	let {
		value,
		tone,
		icon,
		before,
		after,
		large = false
	}: { value: string; tone?: 'in' | 'out'; icon?: IconName; before?: string; after?: string; large?: boolean } = $props();
</script>

<span class="fact" class:fact--in={tone === 'in'} class:fact--out={tone === 'out'} class:fact--lg={large}
	>{#if icon}<Icon name={icon} size={14} />{/if}{#if before}<span>{before}</span>{/if}<span class="fact__amount">{value}</span>{#if after}<span>{after}</span>{/if}</span
>
