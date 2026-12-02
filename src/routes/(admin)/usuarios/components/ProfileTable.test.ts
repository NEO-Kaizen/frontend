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
		profile: { id: '3', name: 'Visualizador', isRoot: false },
		isRoot: false,
		mustChangePassword: false,
		permissions: [{ key: 'request:read', custody: 'all' }],
		...overrides
	} as SessionUser;
}

function renderTable(profiles: Profile[], user = makeUser(), canManage = true) {
	const onedit = vi.fn();
	const onview = vi.fn();
	const onduplicate = vi.fn();
	const onstatus = vi.fn();

	render(ProfileTable, {
		props: { profiles, canManage, user, onedit, onview, onduplicate, onstatus }
	});

	return { onedit, onview, onduplicate, onstatus };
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
		const { onduplicate, onstatus } = renderTable([
			makeProfile({ name: 'Admin Root', isRoot: true })
		]);
		const actions = [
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

describe('ProfileTable — permissões', () => {
	it('abre a página de edição pelo ícone de permissões', async () => {
		const rootUser = makeUser({ isRoot: true });
		const { onedit, onview } = renderTable(
			[
				makeProfile({
					id: 'abc',
					permissions: [{ key: 'request:read', custody: 'all' }]
				})
			],
			rootUser
		);

		const button = screen.getByRole('button', { name: /Editar permissões do perfil Analista/ });
		await fireEvent.click(button);
		expect(onedit).toHaveBeenCalledTimes(1);
		expect(onview).not.toHaveBeenCalled();
		expect(screen.queryByRole('button', { name: /Ocultar|Mostrar/ })).not.toBeInTheDocument();
	});
});

describe('ProfileTable — leitura sem gestão', () => {
	it('exibe apenas a ação de ver permissões', async () => {
		const { onedit, onview, onduplicate, onstatus } = renderTable(
			[makeProfile()],
			makeUser(),
			false
		);

		const button = screen.getByRole('button', { name: /Ver permissões do perfil Analista/ });
		expect(button).not.toHaveAttribute('aria-disabled', 'true');
		await fireEvent.click(button);

		expect(onview).toHaveBeenCalledTimes(1);
		expect(onedit).not.toHaveBeenCalled();
		expect(onduplicate).not.toHaveBeenCalled();
		expect(onstatus).not.toHaveBeenCalled();
		expect(screen.queryByRole('button', { name: /Editar permissões/ })).not.toBeInTheDocument();
	});
});

describe('ProfileTable — edição de permissões bloqueada', () => {
	it('expõe o motivo e não dispara a ação quando falta alçada', async () => {
		const user = makeUser();
		const { onedit, onview } = renderTable(
			[makeProfile({ permissions: [{ key: 'profile:manage', custody: 'all' }] })],
			user
		);

		const button = screen.getByRole('button', { name: /Editar permissões do perfil Analista/ });
		expect(button).toHaveAttribute('aria-disabled', 'true');

		const reasonId = button.getAttribute('aria-describedby');
		expect(reasonId).toBeTruthy();
		expect(document.getElementById(reasonId as string)).toHaveTextContent(/autoridade suficiente/);

		await fireEvent.click(button);
		expect(onedit).not.toHaveBeenCalled();
		expect(onview).not.toHaveBeenCalled();
	});
});

describe('ProfileTable — leitura com gestão sem alçada', () => {
	it('oferece Ver permissões quando o gestor não domina a linha', async () => {
		const { onedit, onview } = renderTable([makeProfile({ name: 'Admin Root', isRoot: true })]);

		const viewButton = screen.getByRole('button', {
			name: /Ver permissões do perfil Gestor Administrador/
		});
		await fireEvent.click(viewButton);

		expect(onview).toHaveBeenCalledTimes(1);
		expect(onedit).not.toHaveBeenCalled();
		expect(
			screen.getByRole('button', { name: /Editar permissões do perfil Gestor Administrador/ })
		).toHaveAttribute('aria-disabled', 'true');
	});
});

describe('ProfileTable — ações permitidas', () => {
	it('permite focar e acionar as ações sem descrição de bloqueio', async () => {
		const { onedit, onduplicate, onstatus } = renderTable([makeProfile()]);
		const actions = [
			{ name: /Editar permissões do perfil Analista/, callback: onedit },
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
