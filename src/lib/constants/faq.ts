export interface FaqItem {
	id: string;
	question: string;
	answer: string;
	tags?: string[];
}

export interface FaqCategory {
	id: string;
	title: string;
	description: string;
	items: FaqItem[];
}

export const FAQ_CATEGORIES: FaqCategory[] = [
	{
		id: 'solicitacoes',
		title: 'Solicitações',
		description: 'Como abrir e registrar um pedido no portal.',
		items: [
			{
				id: 'como-abrir-solicitacao',
				question: 'Como abrir uma solicitação?',
				answer:
					'Na página inicial, clique em "Abrir Solicitação" e preencha o formulário. Os campos marcados como obrigatórios precisam ser preenchidos para concluir o envio. Ao final, a solicitação é registrada e você recebe um protocolo para acompanhamento.',
				tags: ['abrir', 'formulário', 'novo pedido', 'protocolo']
			},
			{
				id: 'quem-pode-abrir',
				question: 'Quem pode abrir uma solicitação?',
				answer:
					'Isso depende do modo configurado pelo administrador do portal. O portal pode permitir solicitações identificadas, anônimas ou ambos. Quando a identificação for exigida, informe os dados solicitados no formulário.',
				tags: ['anônimo', 'identificado', 'permissão']
			},
			{
				id: 'campos-obrigatorios',
				question: 'Preciso preencher todos os campos do formulário?',
				answer:
					'Não. Apenas os campos obrigatórios precisam ser preenchidos. Campos opcionais ajudam a equipe a entender melhor a demanda, mas não impedem o envio quando não se aplicam ao seu caso.',
				tags: ['obrigatório', 'opcional', 'campos']
			},
			{
				id: 'protocolo-o-que-e',
				question: 'O que é o protocolo da solicitação?',
				answer:
					'O protocolo é o código que identifica sua solicitação. Guarde-o: ele é a forma mais rápida de consultar o andamento em "Acompanhar Solicitações".',
				tags: ['protocolo', 'código', 'número']
			}
		]
	},
	{
		id: 'acompanhamento',
		title: 'Acompanhamento',
		description: 'Como consultar o andamento de uma solicitação.',
		items: [
			{
				id: 'como-acompanhar',
				question: 'Como acompanho minha solicitação?',
				answer:
					'Acesse "Acompanhar Solicitações" pelo menu ou pela página inicial. Você pode consultar pelo protocolo ou pelo e-mail informado no cadastro da solicitação.',
				tags: ['acompanhar', 'status', 'consultar', 'protocolo', 'e-mail']
			},
			{
				id: 'nao-encontro-solicitacao',
				question: 'Não encontrei minha solicitação. O que fazer?',
				answer:
					'Confira se o protocolo foi digitado corretamente ou se o e-mail é o mesmo usado no envio da solicitação. Se você estiver conectado, a área de acompanhamento também mostra as solicitações vinculadas à sua conta.',
				tags: ['não encontrei', 'erro', 'protocolo', 'e-mail']
			},
			{
				id: 'status-solicitacao',
				question: 'O que significa o status da solicitação?',
				answer:
					'O status indica em que etapa a solicitação está. Ele é atualizado pela equipe responsável conforme o atendimento avança. Para ver o detalhe, abra a solicitação pela tela de acompanhamento.',
				tags: ['status', 'etapa', 'andamento']
			}
		]
	},
	{
		id: 'acesso-e-conta',
		title: 'Acesso e conta',
		description: 'Entrada no portal e uso da conta.',
		items: [
			{
				id: 'como-fazer-login',
				question: 'Como faço login no portal?',
				answer:
					'Clique em "Acesso Administrativo" ou em "Entrar" e informe seu e-mail e senha. O acesso administrativo é destinado a usuários com perfil autorizado pelo administrador.',
				tags: ['login', 'entrar', 'senha', 'acesso']
			},
			{
				id: 'esqueci-senha',
				question: 'Esqueci minha senha. Como recuperar?',
				answer:
					'Procure o administrador responsável pelo portal para redefinir seu acesso. Se você já está autenticado e deseja alterar a senha, use a opção de redefinição de senha disponível na área interna.',
				tags: ['senha', 'recuperar', 'esqueci', 'administrador']
			},
			{
				id: 'sem-autorizacao',
				question: 'Estou vendo "sem autorização". Por quê?',
				answer:
					'Algumas áreas do portal são restritas a perfis específicos. Se você acredita que deveria ter acesso, confirme com o administrador qual perfil está vinculado à sua conta.',
				tags: ['autorização', 'permissão', 'acesso negado']
			}
		]
	},
	{
		id: 'notificacoes-e-privacidade',
		title: 'Notificações e privacidade',
		description: 'Atualizações e cuidado com dados.',
		items: [
			{
				id: 'recebo-notificacoes',
				question: 'Vou receber atualizações sobre minha solicitação?',
				answer:
					'Quando você estiver autenticado, o portal pode exibir notificações sobre eventos relacionados às suas solicitações. O acompanhamento pelo protocolo também permite consultar o status a qualquer momento.',
				tags: ['notificação', 'atualização', 'alerta']
			},
			{
				id: 'dados-seguros',
				question: 'Posso informar dados sensíveis na solicitação?',
				answer:
					'Informe apenas os dados necessários para a análise da sua demanda. Evite incluir senhas ou informações pessoais que não sejam relevantes. Quando o formulário indicar tratamento de informação restrita, descreva o tipo de dado sem expor o conteúdo sensível.',
				tags: ['privacidade', 'dados sensíveis', 'LGPD', 'segurança']
			}
		]
	},
	{
		id: 'suporte',
		title: 'Suporte',
		description: 'Quando precisar de ajuda adicional.',
		items: [
			{
				id: 'nao-achei-resposta',
				question: 'Não achei resposta para minha dúvida. O que fazer?',
				answer:
					'Revise as categorias desta página ou use a busca acima. Se a dúvida for sobre uma solicitação específica, consulte o protocolo em "Acompanhar Solicitações". Para questões de acesso ou permissão, fale com o administrador do portal.',
				tags: ['ajuda', 'suporte', 'contato', 'administrador']
			}
		]
	}
];

export function normalizeFaqText(value: string): string {
	return value
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim();
}
