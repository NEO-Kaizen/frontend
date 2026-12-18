<script lang="ts">
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		loading?: boolean;
		disabled?: boolean;
		iconOnly?: boolean;
		ariaLabel?: string;
		onExport: () => void;
	}

	let {
		loading = false,
		disabled = false,
		iconOnly = false,
		ariaLabel,
		onExport
	}: Props = $props();

	const accessibleLabel = $derived(ariaLabel ?? 'Exportar PDF');
</script>

<Button
	variant="outline"
	{loading}
	{disabled}
	class={iconOnly ? 'pdf-icon-action' : undefined}
	aria-label={iconOnly ? accessibleLabel : undefined}
	title={iconOnly ? accessibleLabel : undefined}
	onclick={onExport}
>
	{#if !loading}
		<Icon iconName="download" iconSize="sm" />
	{/if}

	{#if !iconOnly}
		<span>{loading ? 'Gerando PDF…' : 'Exportar PDF'}</span>
	{/if}
</Button>

<style>
	:global(button.pdf-icon-action) {
		width: 32px;
		height: 32px;
		padding: 0;
		flex: none;
	}
</style>
