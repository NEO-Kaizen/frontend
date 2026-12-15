import { fireEvent, screen } from '@testing-library/svelte';

// O jsdom não implementa `showModal()`; o conteúdo do ConfirmDialog continua
// no DOM e o clique segue o fluxo real do componente.
export async function clickSuggestionDialogButton(label: string): Promise<void> {
	const button = screen.getByText(label).closest('button');
	if (!(button instanceof HTMLButtonElement)) {
		throw new Error(`Botão "${label}" do diálogo de confirmação não encontrado.`);
	}
	await fireEvent.click(button);
}
