import { render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Footer from './Footer.svelte';

const mocks = vi.hoisted(() => ({
	page: {
		data: {
			portalConfig: {
				platformName: 'MAAT',
				assets: {
					faviconLightUrl: '/favicon-light.svg',
					faviconDarkUrl: '/favicon-dark.svg',
					logoLightUrl: '/logo-light.svg',
					logoDarkUrl: '/logo-dark.svg',
					logoUsePrimaryColor: false,
					avatarLightUrl: '/avatar-light.svg',
					avatarDarkUrl: '/avatar-dark.svg'
				}
			}
		}
	}
}));

vi.mock('$app/state', () => ({ page: mocks.page }));

vi.mock('$app/paths', () => ({
	resolve: (route: string) => route.replace(/\/\([^)]*\)/g, '') || '/'
}));

describe('Footer', () => {
	beforeEach(() => {
		mocks.page.data.portalConfig.platformName = 'MAAT';
	});

	it('renderiza a variante compacta por padrão sem links rápidos', () => {
		render(Footer);

		expect(screen.getByText('MAAT')).toBeInTheDocument();
		expect(
			screen.getByText(`© ${new Date().getFullYear()} MAAT. Todos os direitos reservados.`)
		).toBeInTheDocument();
		expect(screen.getByText('Desenvolvido pela Turma 8 Kaizen — Alpha EdTech')).toBeInTheDocument();
		expect(screen.queryByRole('navigation', { name: 'Acesso rápido' })).not.toBeInTheDocument();
		expect(screen.queryByText('Powered by MAAT Flow')).not.toBeInTheDocument();
	});

	it('renderiza a variante completa com seções e links resolvidos', () => {
		render(Footer, { props: { variant: 'full' } });

		expect(screen.getByRole('heading', { level: 2, name: 'MAAT' })).toBeInTheDocument();
		expect(screen.getByRole('navigation', { name: 'Acesso rápido' })).toBeInTheDocument();
		expect(screen.getByRole('heading', { level: 2, name: 'Acesso rápido' })).toBeInTheDocument();
		expect(
			screen.getByRole('heading', { level: 2, name: 'Informações importantes' })
		).toBeInTheDocument();
		expect(screen.getByRole('heading', { level: 2, name: 'Desenvolvedores' })).toBeInTheDocument();

		expect(screen.getByRole('link', { name: 'Abrir solicitação' })).toHaveAttribute(
			'href',
			'/solicitacao'
		);
		expect(screen.getByRole('link', { name: 'Acompanhar solicitação' })).toHaveAttribute(
			'href',
			'/acompanhar'
		);
		expect(screen.getByRole('link', { name: 'Acesso administrativo' })).toHaveAttribute(
			'href',
			'/login'
		);

		expect(
			screen.getByText('Guarde o número de protocolo para consultar o andamento.')
		).toBeInTheDocument();
		expect(screen.queryByText('Powered by MAAT Flow')).not.toBeInTheDocument();
	});

	it('exibe Powered by MAAT Flow apenas quando o portal é rebrandeado', () => {
		mocks.page.data.portalConfig.platformName = 'Prefeitura Exemplo';

		const { unmount } = render(Footer, { props: { variant: 'compact' } });
		expect(screen.getByText('Powered by MAAT Flow')).toBeInTheDocument();
		unmount();

		render(Footer, { props: { variant: 'full' } });
		expect(screen.getByText('Powered by MAAT Flow')).toBeInTheDocument();
		expect(
			screen.getByText(
				`© ${new Date().getFullYear()} Prefeitura Exemplo. Todos os direitos reservados.`
			)
		).toBeInTheDocument();
	});
});
