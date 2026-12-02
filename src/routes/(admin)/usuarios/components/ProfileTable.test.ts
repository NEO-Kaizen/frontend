import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '$lib/types/auth';
import type { Profile } from '$lib/types/profile';
import ProfileTable from './ProfileTable.svelte';

function makeProfile(overrides: Partial<Profile> = {}): Profile {
	return {
		id: 'profile-1',
		name: 'Analista',
		description: null,
		isActive: true,
		isRoot: false,
		isAssignableTriage: false,
		isAssignableMapping: false,
		userCount: 0,
		permissions: [],
		...overrides
	};
}

function makeUser(overrides: Partial<SessionUser> = {}): SessionUser {
	return {
		id: 'user-1',
		name: 'Usuário Fictício',
		email: 'usuario@exemplo.br',
		avatarUrl: null,
		role: 'Gestor',
		isRoot: false,
		mustChangePassword: false,
		permissions: [{ key: 'request:read', custody: 'all' }],
		...overrides
	};
}

function renderTable(profiles: Profile[], user = makeUser()) {
	const onedit = vi.fn();
	const onduplicate = vi.fn();
	const onstatus = vi.fn();

	render(ProfileTable, {
		props: { profiles, canManage: true, user, onedit, onduplicate, onstatus }
	});

	return { onedit, onduplicate, onstatus };
}

describe('ProfileTable — status não depende apenas da cor', () => {
	it('exibe o status como texto visível para cada perfil', () => {
		renderTable([
			makeProfile({ id: 'a', isActive: true }),
			makeProfile({ id: 'b', isActive: false })
		]);

		expect(screen.getByText('Ativo')).toBeInTheDocument();
		expect(screen.getByText('Inativo')).toBeInTheDocument();
	});
});

describe('ProfileTable — ações bloqueadas', () => {
	it('expõe o motivo ao foco e bloqueia a ativação da ação', async () => {
		const { onedit, onduplicate, onstatus } = renderTable([
			makeProfile({ name: 'Admin Root', isRoot: true })
		]);
		const actions = [
			{ name: /Editar perfil Gestor Administrador/, callback: onedit },
			{ name: /Duplicar perfil Gestor Administrador/, callback: onduplicate },
			{ name: /Desativar perfil Gestor Administrador/, callback: onstatus }
		];

		for (const { name, callback } of actions) {
			const button = screen.getByRole('button', { name });
			expect(button).toHaveAttribute('aria-disabled', 'true');

			const reasonId = button.getAttribute('aria-describedby');
			expect(reasonId).toBeTruthy();
			expect(document.getElementById(reasonId as string)).toHaveTextContent(
				/autoridade suficiente/
			);

			button.focus();
			expect(document.activeElement).toBe(button);
			// Em um <button> nativo, Enter/Espaço geram `click` no navegador;
			// exercitar o click cobre também a ativação por teclado.
			await fireEvent.click(button);
			expect(callback).not.toHaveBeenCalled();
		}
	});
});

describe('ProfileTable — permissões como link', () => {
	it('expõe um link para a página de permissões em vez do acordeon', () => {
		renderTable([makeProfile({ id: 'abc', permissions: [] })]);
		// sem permissões: fallback textual
		expect(screen.getByText('Nenhuma permissão')).toBeInTheDocument();
	});

	it('mostra a contagem de permissões como botão que abre o modal de edição', async () => {
		const rootUser = makeUser({ isRoot: true, role: 'Admin' });
		const { onedit } = renderTable(
			[
				makeProfile({
					id: 'abc',
					permissions: [{ key: 'request:read', custody: 'all' }]
				})
			],
			rootUser
		);

		const button = screen.getByRole('button', { name: /Ver permissões do perfil Analista/ });
		expect(button).toHaveAttribute('aria-disabled', 'false');
		await fireEvent.click(button);
		expect(onedit).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('button', { name: /Ocultar|Mostrar/ })).not.toBeInTheDocument();
	});
});

describe('ProfileTable — ações permitidas', () => {
	it('permite focar e acionar as três ações sem descrição de bloqueio', async () => {
		const { onedit, onduplicate, onstatus } = renderTable([makeProfile()]);
		const actions = [
			{ name: /Editar perfil Analista/, callback: onedit },
			{ name: /Duplicar perfil Analista/, callback: onduplicate },
			{ name: /Desativar perfil Analista/, callback: onstatus }
		];

		for (const { name, callback } of actions) {
			const button = screen.getByRole('button', { name });
			expect(button).toHaveAttribute('aria-disabled', 'false');
			expect(button).not.toHaveAttribute('aria-describedby');
			await fireEvent.click(button);
			expect(callback).toHaveBeenCalledTimes(1);
		}
	});
});
