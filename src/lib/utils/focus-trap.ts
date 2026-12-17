const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'[tabindex]:not([tabindex="-1"])'
].join(',');

export function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
	if (!container) return [];

	return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
		(element) =>
			element.tabIndex >= 0 &&
			!element.hasAttribute('disabled') &&
			element.getAttribute('tabindex') !== '-1' &&
			element.getAttribute('aria-hidden') !== 'true' &&
			!element.closest('[inert]') &&
			element.getClientRects().length > 0
	);
}

/**
 * Mantém o foco dentro de `container`. O próprio container pode receber foco
 * (ex.: `tabindex="-1"` ao clicar no padding do diálogo); nesse caso ele conta
 * como "fora" para o Tab não escapar para o restante da página.
 */
export function trapFocus(event: KeyboardEvent, container: HTMLElement | null): void {
	if (event.key !== 'Tab') return;

	const elements = getFocusableElements(container);

	if (elements.length === 0) {
		event.preventDefault();
		return;
	}

	const first = elements[0];
	const last = elements[elements.length - 1];
	const active = document.activeElement;
	const isOutside = !container?.contains(active) || active === container;

	if (event.shiftKey) {
		if (active === first || isOutside) {
			event.preventDefault();
			last.focus();
		}
		return;
	}

	if (active === last || isOutside) {
		event.preventDefault();
		first.focus();
	}
}
