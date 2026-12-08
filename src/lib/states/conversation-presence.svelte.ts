// Presença local da Conversa: usada pelo sino para não tocar toast quando a
// Conversa está aberta e a aba visível. Não é presença online nem vai ao backend.
class ConversationPresence {
	openProtocols = $state<string[]>([]);
	visible = $state(true);

	setOpen(protocol: string, open: boolean): void {
		const without = this.openProtocols.filter((item) => item !== protocol);
		this.openProtocols = open ? [...without, protocol] : without;
	}

	setVisible(visible: boolean): void {
		this.visible = visible;
	}

	isOpenAndVisible(protocol: string): boolean {
		return this.visible && this.openProtocols.includes(protocol);
	}
}

export const conversationPresence = new ConversationPresence();
