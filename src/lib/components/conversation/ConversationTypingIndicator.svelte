<script lang="ts">
	import type { ConversationTypingAuthor } from '$lib/states/conversation.svelte';

	interface Props {
		author: ConversationTypingAuthor | null;
	}

	let { author }: Props = $props();
</script>

{#if author}
	<p class="typing-indicator" role="status" aria-live="polite">
		<span class="typing-dots" aria-hidden="true">
			<span></span>
			<span></span>
			<span></span>
		</span>
		{author.name} está digitando…
	</p>
{/if}

<style>
	.typing-indicator {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-inter);
		font-size: 12px;
		color: var(--gray);
	}

	.typing-dots {
		display: inline-flex;
		gap: 3px;
	}

	.typing-dots span {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: var(--secondary-color);
		animation: typing-bounce 1s infinite ease-in-out;
	}

	.typing-dots span:nth-child(2) {
		animation-delay: 120ms;
	}

	.typing-dots span:nth-child(3) {
		animation-delay: 240ms;
	}

	@keyframes typing-bounce {
		0%,
		60%,
		100% {
			transform: translateY(0);
			opacity: 0.4;
		}
		30% {
			transform: translateY(-3px);
			opacity: 1;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.typing-dots span {
			animation: none;
		}
	}
</style>
