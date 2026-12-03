import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import type { DuplicateAlertItem } from '$lib/types/duplicate';
import DuplicateRequestCard from './DuplicateRequestCard.svelte';

const duplicateRequest: DuplicateAlertItem = {
	publicId: '8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90',
	title: 'Automatizar conciliação bancária',
	summary: 'Conferência de extratos e lançamentos com trilha de auditoria.',
	category: 'Automação',
	status: 'Concluída',
	period: '2026-Q4'
};

describe('DuplicateRequestCard', () => {
	it('renderiza título, resumo e metadados públicos', () => {
		render(DuplicateRequestCard, { props: { duplicateRequest } });

		expect(screen.getByText(duplicateRequest.title)).toBeInTheDocument();
		expect(screen.getByText(duplicateRequest.summary)).toBeInTheDocument();
		expect(screen.getByText(duplicateRequest.category)).toBeInTheDocument();
		expect(screen.getByText(duplicateRequest.status)).toBeInTheDocument();
		expect(screen.getByText(duplicateRequest.period)).toBeInTheDocument();
	});

	it('usa heading nível 3 quando titleTag é h3', () => {
		render(DuplicateRequestCard, { props: { duplicateRequest, titleTag: 'h3' } });

		expect(
			screen.getByRole('heading', { level: 3, name: duplicateRequest.title })
		).toBeInTheDocument();
	});

	it('não renderiza parágrafo de resumo quando o resumo é vazio', () => {
		const { container } = render(DuplicateRequestCard, {
			props: { duplicateRequest: { ...duplicateRequest, summary: '' } }
		});

		expect(container.querySelector('.duplicate-summary')).toBeNull();
	});
});
