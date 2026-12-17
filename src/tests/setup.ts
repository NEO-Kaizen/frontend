import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/svelte';
import { afterEach } from 'vitest';

if (!window.matchMedia) {
	window.matchMedia = (query: string): MediaQueryList => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false
	});
}

// jsdom não implementa a Web Animations API usada pelas transições do Svelte.
if (!Element.prototype.animate) {
	Element.prototype.animate = function animate() {
		let onfinish: (() => void) | null = null;

		const animation = {
			cancel: () => {},
			finish: () => {},
			play: () => {},
			pause: () => {},
			reverse: () => {},
			currentTime: 0,
			playState: 'finished',
			effect: null,
			get onfinish() {
				return onfinish;
			},
			set onfinish(value: (() => void) | null) {
				onfinish = value;

				if (typeof value === 'function') {
					queueMicrotask(() => value());
				}
			}
		};

		return animation as unknown as Animation;
	} as Element['animate'];
}

afterEach(() => {
	cleanup();
});
