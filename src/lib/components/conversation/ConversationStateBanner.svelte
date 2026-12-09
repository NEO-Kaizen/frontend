<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { CONVERSATION_EDIT_WINDOW_MS, type ConversationState } from '$lib/types/conversation';

	interface Props {
		state: ConversationState;
		mode: 'tracking' | 'internal';
		readOnly?: boolean;
		canManageMessages?: boolean;
	}

	let { state, mode, readOnly = false, canManageMessages = true }: Props = $props();

	const editWindowMinutes = Math.round(CONVERSATION_EDIT_WINDOW_MS / 60_000);

	const banner = $derived.by(() => {
		if (state.awaitingResponsible) {
			return {
				tone: 'waiting',
				icon: 'schedule' as const,
				title: 'Aguardando designação do Responsável',
				description:
					'Ninguém pode enviar Mensagens enquanto a solicitação não tiver um Responsável designado.'
			};
		}

		if (state.isTerminal) {
			return {
				tone: 'terminal',
				icon: 'lock' as const,
				title: 'Conversa somente para leitura',
				description: canManageMessages
					? 'A solicitação foi encerrada. O histórico continua disponível e o Responsável ainda pode remover Mensagens por moderação.'
					: 'A solicitação foi encerrada. O histórico continua disponível, mas não é possível enviar, editar ou excluir Mensagens.'
			};
		}

		if (state.responseLocked) {
			return {
				tone: 'locked',
				icon: 'lock' as const,
				title:
					mode === 'tracking' ? 'Sua resposta está bloqueada' : 'Resposta do Solicitante bloqueada',
				description:
					mode === 'tracking'
						? readOnly
							? 'Você pode ler o histórico. O Responsável precisa liberar a resposta para você escrever.'
							: 'Você pode ler o histórico e baixar anexos. O Responsável precisa liberar a resposta para você escrever.'
						: 'O Responsável pode liberar a resposta do Solicitante quando for apropriado.'
			};
		}

		return {
			tone: 'unlocked',
			icon: 'lockOpen' as const,
			title: 'Resposta do Solicitante liberada',
			description: readOnly
				? 'A resposta está liberada. O envio será habilitado quando esta etapa permitir escrita.'
				: mode === 'tracking'
					? canManageMessages
						? `Você pode enviar Mensagens, editar e excluir as suas dentro de ${editWindowMinutes} minutos.`
						: 'Você pode enviar Mensagens enquanto a resposta estiver liberada.'
					: 'O Solicitante pode responder à Conversa.'
		};
	});
</script>

<div
	class="state-banner"
	class:state-banner--waiting={banner.tone === 'waiting'}
	class:state-banner--terminal={banner.tone === 'terminal'}
	class:state-banner--locked={banner.tone === 'locked'}
	class:state-banner--unlocked={banner.tone === 'unlocked'}
	role="status"
	data-testid="conversation-state-banner"
	data-state={banner.tone}
>
	<Icon iconName={banner.icon} iconSize="sm" />
	<div class="state-copy">
		<strong>{banner.title}</strong>
		<p>{banner.description}</p>
	</div>
</div>

<style>
	.state-banner {
		display: flex;
		align-items: flex-start;
		gap: var(--spacing-sm);
		padding: 12px 14px;
		border: 1px solid var(--border-color);
		border-radius: var(--radius-sm);
		background: var(--surface);
		font-family: var(--font-inter);
	}

	.state-banner--waiting {
		border-color: color-mix(in srgb, var(--status-yellow) 45%, var(--border-color));
		background: color-mix(in srgb, var(--status-yellow-bg) 55%, var(--white));
	}

	.state-banner--terminal {
		border-color: color-mix(in srgb, var(--status-red) 30%, var(--border-color));
		background: color-mix(in srgb, var(--status-red-bg) 45%, var(--white));
	}

	.state-banner--locked {
		border-color: color-mix(in srgb, var(--status-yellow) 35%, var(--border-color));
		background: color-mix(in srgb, var(--status-yellow-bg) 40%, var(--white));
	}

	.state-banner--unlocked {
		border-color: color-mix(in srgb, var(--status-green) 30%, var(--border-color));
		background: color-mix(in srgb, var(--status-green-bg) 40%, var(--white));
	}

	.state-copy {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.state-copy strong {
		font-size: 13px;
		font-weight: 700;
		color: var(--black);
	}

	.state-copy p {
		margin: 0;
		font-size: 12px;
		line-height: 1.45;
		color: var(--gray);
	}
</style>
