<!-- Menu de ações por linha (botão "três pontos"). Posicionado com `fixed`
     para não ser cortado pelo `overflow` das tabelas. -->
<script lang="ts" module>
	import type { IconName } from '$lib/types/icons';

	export interface RowAction {
		key: string;
		label: string;
		icon?: IconName;
		disabled?: boolean;
		// Motivo exibido quando a ação está desabilitada.
		hint?: string;
		onselect: () => void;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';

	interface Props {
		// Rótulo acessível do botão, ex.: "Ações da solicitação MAAT-XXXX-XXXX".
		label: string;
		actions: RowAction[];
		busy?: boolean;
	}

	let { label, actions, busy = false }: Props = $props();

	const menuId = $props.id();
	const MENU_OFFSET_PX = 4;

	let isOpen = $state(false);
	let trigger: HTMLButtonElement | undefined = $state();
	let menu: HTMLDivElement | undefined = $state();
	let position = $state({ top: 0, right: 0 });

	function menuItems(): HTMLButtonElement[] {
		return Array.from(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
	}

	// Itens desabilitados continuam focáveis (`aria-disabled`, padrão WAI-ARIA de
	// menu): o foco sempre entra no menu, então Esc e setas funcionam mesmo quando
	// a única ação está desabilitada (ex.: /acompanhar anônimo), e o motivo é lido.
	async function open(focus: 'first' | 'last' = 'first'): Promise<void> {
		if (!trigger) return;
		const rect = trigger.getBoundingClientRect();
		position = { top: rect.bottom + MENU_OFFSET_PX, right: window.innerWidth - rect.right };
		isOpen = true;
		await tick();
		const items = menuItems();
		(focus === 'first' ? items[0] : items.at(-1))?.focus();
	}

	function close(returnFocus = false): void {
		if (!isOpen) return;
		isOpen = false;
		if (returnFocus) trigger?.focus();
	}

	function toggle(): void {
		if (isOpen) close();
		else void open();
	}

	function select(action: RowAction): void {
		if (action.disabled) return;
		close(true);
		action.onselect();
	}

	function moveFocus(step: 1 | -1): void {
		const items = menuItems();
		if (items.length === 0) return;
		const current = items.indexOf(document.activeElement as HTMLButtonElement);
		const next = (current + step + items.length) % items.length;
		items[next]?.focus();
	}

	function handleMenuKeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			moveFocus(1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			moveFocus(-1);
		} else if (event.key === 'Escape') {
			event.preventDefault();
			close(true);
		} else if (event.key === 'Tab') {
			close();
		}
	}

	// Teclado no gatilho: setas abrem o menu (focando o primeiro/último item) e
	// Esc fecha mesmo se o foco ainda estiver no botão.
	function handleTriggerKeydown(event: KeyboardEvent): void {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			void open(event.key === 'ArrowDown' ? 'first' : 'last');
		} else if (event.key === 'Escape' && isOpen) {
			event.preventDefault();
			close(true);
		}
	}

	function handleOutside(event: PointerEvent): void {
		const target = event.target as Node | null;
		if (!isOpen || !target) return;
		if (menu?.contains(target) || trigger?.contains(target)) return;
		close();
	}
</script>

<svelte:window
	onpointerdown={handleOutside}
	onresize={() => close()}
	onscrollcapture={() => close()}
/>

<button
	bind:this={trigger}
	type="button"
	class="trigger"
	class:open={isOpen}
	aria-label={label}
	aria-haspopup="menu"
	aria-expanded={isOpen}
	aria-controls={isOpen ? menuId : undefined}
	aria-busy={busy}
	disabled={busy}
	onclick={toggle}
	onkeydown={handleTriggerKeydown}
>
	{#if busy}
		<span class="spinner" aria-hidden="true"></span>
	{:else}
		<Icon iconName="more" iconSize="md" />
	{/if}
</button>

{#if isOpen}
	<div
		bind:this={menu}
		id={menuId}
		class="menu"
		role="menu"
		tabindex="-1"
		aria-label={label}
		style:top="{position.top}px"
		style:right="{position.right}px"
		onkeydown={handleMenuKeydown}
	>
		{#each actions as action (action.key)}
			<button
				type="button"
				role="menuitem"
				class="menu-item"
				aria-disabled={action.disabled ? 'true' : undefined}
				title={action.disabled ? action.hint : undefined}
				onclick={() => select(action)}
			>
				{#if action.icon}
					<Icon iconName={action.icon} iconSize="sm" />
				{/if}
				<span class="menu-text">
					<span>{action.label}</span>
					{#if action.disabled && action.hint}
						<span class="menu-hint">{action.hint}</span>
					{/if}
				</span>
			</button>
		{/each}
	</div>
{/if}

<style>
	.trigger {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--gray);
		cursor: pointer;
	}

	.trigger:hover,
	.trigger.open {
		background: var(--background-color);
		color: var(--text-color-primary);
	}

	.trigger:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}

	.trigger:disabled {
		cursor: progress;
	}

	.menu {
		position: fixed;
		z-index: 1000;
		min-width: 200px;
		/* Inset nas laterais: o hover arredondado do item fica dentro da borda curva. */
		padding: var(--spacing-xs);
		background: var(--white);
		border: var(--border-default);
		border-radius: var(--radius-md);
		box-shadow: var(--regular-shadow);
	}

	.menu-item {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		width: 100%;
		padding: var(--spacing-sm) var(--spacing-md);
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--text-color-primary);
		font: var(--paragrafo);
		font-size: 14px;
		text-align: left;
		cursor: pointer;
	}

	.menu-item:hover:not([aria-disabled='true']),
	.menu-item:focus-visible {
		background: var(--background-color);
		outline: none;
	}

	.menu-item[aria-disabled='true'] {
		color: var(--gray);
		cursor: not-allowed;
	}

	.menu-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.menu-hint {
		font-size: 12px;
		color: var(--gray);
	}

	.spinner {
		width: 16px;
		height: 16px;
		border: 2px solid currentColor;
		border-right-color: transparent;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
