import { browser } from '$app/environment';
import { describe, it, expect } from 'vitest';

describe('env', () => {
	it('browser', () => {
		expect(browser).toBe(false);
	});
});