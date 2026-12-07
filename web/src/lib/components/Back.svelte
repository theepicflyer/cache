<script lang="ts">
	import Icon from './Icon.svelte';

	/** The way back from a screen below the nav's own: a pill at the top of its header, named for where it goes. */
	let { href, label }: { href: string; label: string } = $props();
</script>

<a class="back wn-press" {href}><Icon name="chevron-left" size={18} />{label}</a>
