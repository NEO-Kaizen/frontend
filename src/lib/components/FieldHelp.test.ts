import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { SOLICITATION_HELP } from '$lib/constants/solicitation-help';
import Input from './Input.svelte';
import Select from './Select.svelte';
import Textarea from './Textarea.svelte';

describe('textos de apoio e tooltips (RF05)', () => {
	it('Input exibe o texto de apoio e o liga ao campo por aria-describedby', () => {
		render(Input, {
			props: { label: 'E-mail corporativo', support: 'Ex.: nome.sobrenome@empresa.com' }
		});

		const input = screen.getByLabelText('E-mail corporativo');
		const support = screen.getByText('Ex.: nome.sobrenome@empresa.com');

		expect(support).toHaveAttribute('id', input.getAttribute('aria-describedby'));
		expect(input).toHaveAccessibleDescription('Ex.: nome.sobrenome@empresa.com');
	});

	it('Input mantém apoio e erro juntos em aria-describedby', () => {
		render(Input, {
			props: { label: 'Campo', support: 'Apoio', error: 'Campo obrigatório.' }
		});

		const input = screen.getByLabelText('Campo');
		const describedBy = input.getAttribute('aria-describedby')?.split(' ') ?? [];

		expect(describedBy).toHaveLength(2);
		expect(input).toHaveAccessibleDescription('Apoio Campo obrigatório.');
	});

	it('Input expõe o tooltip com role=tooltip ligado ao gatilho', () => {
		render(Input, {
			props: { label: 'Esforço', info: 'Estimativa usada para priorizar a demanda.' }
		});

		const trigger = screen.getByRole('button', { name: 'Ajuda sobre Esforço' });
		const tooltip = screen.getByRole('tooltip');

		expect(tooltip).toHaveTextContent('Estimativa usada para priorizar a demanda.');
		expect(trigger).toHaveAttribute('aria-describedby', tooltip.id);
	});

	it('Textarea exibe apoio sem alterar a descrição acessível do campo', () => {
		render(Textarea, {
			props: { label: 'Descrição', support: 'Descreva o contexto e o resultado.' }
		});

		const textarea = screen.getByLabelText('Descrição');
		const support = screen.getByText('Descreva o contexto e o resultado.');

		expect(support).toHaveAttribute('id', textarea.getAttribute('aria-describedby'));
		expect(textarea).toHaveAccessibleDescription('Descreva o contexto e o resultado.');
	});

	it('Select combina apoio e erro na descrição acessível', () => {
		render(Select, {
			props: {
				label: 'Categoria',
				options: [{ value: 'automacao', label: 'Automação' }],
				support: 'Escolha a categoria mais próxima.',
				error: 'Selecione uma categoria.'
			}
		});

		const select = screen.getByLabelText('Categoria');

		expect(select).toHaveAccessibleDescription(
			'Escolha a categoria mais próxima. Selecione uma categoria.'
		);
	});
});

describe('SOLICITATION_HELP', () => {
	it('não contém textos de apoio ou tooltip vazios', () => {
		const steps = Object.values(SOLICITATION_HELP) as unknown as Array<
			Record<string, { support?: string; info?: string }>
		>;

		for (const step of steps) {
			for (const help of Object.values(step)) {
				const texts = [help.support, help.info].filter((text): text is string => Boolean(text));

				expect(texts.length).toBeGreaterThan(0);
				for (const text of texts) {
					expect(text.trim()).not.toBe('');
				}
			}
		}
	});
});
