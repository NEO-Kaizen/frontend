import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import RelatedTrackingRequests from './RelatedTrackingRequests.svelte';

const item: DuplicateAlertItem = {
	publicId: '8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90',
	title: 'Automatizar conciliação bancária',
	summary: 'Conferência de extratos e lançamentos com trilha de auditoria.',
	category: 'Automação',
	status: 'Concluída',
	period: '2026-Q4'
};

describe('RelatedTrackingRequests', () => {
	it('renderiza a seção aberta com o título novo', () => {
		const { container } = render(RelatedTrackingRequests, {
			props: { relatedRequests: [item] }
		});

		expect(screen.getByRole('region', { name: 'Possíveis duplicidades' })).toBeInTheDocument();
		expect(screen.getByRole('heading', { level: 2, name: 'Possíveis duplicidades' })).toBeVisible();
		expect(container.querySelector('details')).toHaveAttribute('open');
		expect(screen.getByRole('heading', { level: 3, name: item.title })).toBeVisible();
	});

	it('não renderiza nada quando a lista está vazia', () => {
		const { container } = render(RelatedTrackingRequests, {
			props: { relatedRequests: [] }
		});

		expect(container.querySelector('.related-requests')).toBeNull();
	});
});
