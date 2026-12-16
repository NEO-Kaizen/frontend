/**
 * Decide quando uma atualização automática deve esperar.
 *
 * A fila não pode substituir dados enquanto o usuário digita, preenche um
 * formulário, mantém um modal aberto ou navega para outra consulta. O probe é
 * estrutural para permitir teste sem DOM; a página fornece o `Element` real.
 */
const EDITABLE_SELECTOR = 'input, textarea, select, [contenteditable="true"]';
const DIALOG_SELECTOR = '[role="dialog"], [role="alertdialog"]';

export interface FocusTargetLike {
	matches(selector: string): boolean;
	closest(selector: string): unknown;
}

export interface InteractionProbe {
	activeElement: FocusTargetLike | null;
	/** Diálogo, dropdown expandido ou detalhe aberto que a releitura fecharia. */
	hasBlockingInteraction: boolean;
	isNavigating: boolean;
}

export function isInteractionProtected(probe: InteractionProbe): boolean {
	if (probe.isNavigating || probe.hasBlockingInteraction) return true;
	if (!probe.activeElement) return false;

	return (
		probe.activeElement.matches(EDITABLE_SELECTOR) ||
		probe.activeElement.closest(DIALOG_SELECTOR) !== null
	);
}
