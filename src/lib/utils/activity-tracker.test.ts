import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTIVITY_TOUCH_THROTTLE_MS, trackUserActivity } from './activity-tracker';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

describe('activity-tracker', () => {
	let now = 0;
	let stop: (() => void) | null = null;

	afterEach(() => {
		stop?.();
		stop = null;
		now = 0;
	});

	it('reneva na primeira ação e no máximo uma vez por intervalo', () => {
		const onActivity = vi.fn();
		stop = trackUserActivity(onActivity, { now: () => now });

		window.dispatchEvent(new Event('pointerdown'));
		expect(onActivity).toHaveBeenCalledTimes(1);

		now = ACTIVITY_TOUCH_THROTTLE_MS - 1;
		window.dispatchEvent(new Event('keydown'));
		expect(onActivity).toHaveBeenCalledTimes(1);

		now = ACTIVITY_TOUCH_THROTTLE_MS;
		window.dispatchEvent(new Event('wheel'));
		expect(onActivity).toHaveBeenCalledTimes(2);
	});

	it.each(ACTIVITY_EVENTS)('conta o evento %s', (eventName) => {
		const onActivity = vi.fn();
		stop = trackUserActivity(onActivity, { now: () => now });

		window.dispatchEvent(new Event(eventName));

		expect(onActivity).toHaveBeenCalledTimes(1);
	});

	it('não renova em segundo plano', () => {
		const onActivity = vi.fn();
		stop = trackUserActivity(onActivity, { now: () => now, isVisible: () => false });

		for (const eventName of ACTIVITY_EVENTS) {
			window.dispatchEvent(new Event(eventName));
		}

		expect(onActivity).not.toHaveBeenCalled();
	});

	it('remove todos os listeners ao parar', () => {
		const onActivity = vi.fn();
		stop = trackUserActivity(onActivity, { now: () => now, throttleMs: 0 });
		stop();
		stop = null;

		for (const eventName of ACTIVITY_EVENTS) {
			window.dispatchEvent(new Event(eventName));
		}

		expect(onActivity).not.toHaveBeenCalled();
	});
});
