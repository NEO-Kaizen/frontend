/**
 * Textos de apoio e tooltips do formulário de solicitação (RF05).
 *
 * - `support`: orientação/exemplo exibido abaixo do campo. É informativo e
 *   nunca bloqueia o preenchimento.
 * - `info`: conteúdo do tooltip (ícone "i") ao lado do rótulo, para explicar
 *   campos com interpretação ambígua.
 *
 * O conteúdo fica centralizado aqui para, no futuro, ser migrado para o
 * `PortalConfig` e editado pelo administrador sem duplicar textos nos
 * componentes. Enquanto não houver contrato de backend, esta é a fonte única.
 * Os textos estão em pt-BR puro (a i18n da #317 ainda não foi mergeada).
 */
export interface FieldHelp {
	support?: string;
	info?: string;
}

export const SOLICITATION_HELP = {
	identification: {
		fullName: {
			support: 'Informe seu nome completo, como consta no cadastro.'
		},
		corporateEmail: {
			support: 'Use seu e-mail corporativo. Ex.: nome.sobrenome@empresa.com',
			info: 'Usamos este e-mail para contato e para localizar suas solicitações em "Acompanhar".'
		},
		area: {
			support: 'Informe a área em que você atua hoje.'
		},
		department: {
			support: 'Opcional. Subárea ou departamento específico.'
		},
		manager: {
			support: 'Nome do seu gestor direto, responsável pela demanda.'
		},
		additionalContact: {
			support: 'Opcional. Ramal, celular ou e-mail alternativo.'
		}
	},
	demand: {
		title: {
			support: 'Ex.: Automatizar a conferência de notas fiscais',
			info: 'Um título curto e específico ajuda a identificar a solicitação na fila e na busca.'
		},
		processName: {
			support: 'Ex.: Conciliação bancária diária'
		},
		requestType: {
			info: 'Classifica a solicitação para o time responsável. Em dúvida, escolha a opção mais próxima do seu objetivo.'
		},
		category: {
			info: 'Agrupa solicitações semelhantes e alimenta os indicadores do portal.'
		},
		description: {
			support: 'Descreva o que precisa ser feito, o contexto e o resultado desejado.',
			info: 'Quanto mais específico, menor a chance de o time retornar pedindo mais informações.'
		},
		problem: {
			support: 'Ex.: Hoje a conferência é manual, leva 3 dias e gera erros e retrabalho.'
		},
		justification: {
			support: 'Explique o impacto de manter o processo como está e o benefício esperado.',
			info: 'A justificativa sustenta a priorização da demanda pela triagem.'
		},
		expectedResult: {
			support: 'Ex.: Reduzir o tempo de conferência de 3 dias para 4 horas.',
			info: 'Descreva um resultado observável e, se possível, mensurável.'
		}
	},
	operational: {
		processDescription: {
			support: 'Resuma como o processo funciona hoje, do início ao fim.'
		},
		processSteps: {
			support:
				'Ex.: 1) Receber notas; 2) Conferir valores; 3) Lançar no sistema; 4) Enviar para aprovação.'
		},
		systemsUsed: {
			support: 'Ex.: SAP, Excel, SharePoint'
		},
		executionFrequency: {
			info: 'Com que frequência o processo é executado hoje.'
		},
		volumetry: {
			support: 'Ex.: 500 notas/mês ou 40 pedidos/dia',
			info: 'Ajuda a dimensionar o esforço e a prioridade da solicitação.'
		},
		peopleInvolved: {
			support: 'Quantas pessoas executam ou acompanham o processo hoje.'
		},
		averageExecutionTime: {
			support: 'Tempo médio de uma execução. Ex.: 15 minutos ou 2 horas.'
		},
		monthlyEffortHours: {
			support: 'Ex.: 2 pessoas × 20 h = 40 h por mês.',
			info: 'Estimativa usada para priorizar a demanda; não precisa ser exata.'
		},
		hasManualControls: {
			info: 'Controles manuais são conferências, planilhas paralelas ou aprovações fora do sistema.'
		},
		hasManualControlsDetail: {
			support: 'Ex.: Planilha de conferência mantida pela equipe.'
		},
		mainRisks: {
			support: 'Ex.: Erro de lançamento, atraso no fechamento, perda de informações.'
		},
		clientImpact: {
			support: 'Como o cliente percebe o problema hoje. Ex.: atraso na resposta, retrabalho.'
		},
		operationalImpact: {
			info: 'Grau de impacto do problema nas operações do dia a dia.'
		},
		perceivedCriticality: {
			info: 'Sua percepção de urgência. A triagem pode ajustar a criticidade final.'
		},
		desiredDeadline: {
			info: 'Data desejada para conclusão. É uma expectativa, não uma garantia de entrega.'
		}
	},
	complementary: {
		hasProcessDocumentation: {
			info: 'Pode ser manual, fluxograma, POP ou vídeo.'
		},
		hasProcessDocumentationDetail: {
			support: 'Ex.: link para o POP no SharePoint ou pasta com fluxogramas.'
		},
		hasSimilarSolution: {
			info: 'Soluções já usadas em outras áreas ou sistemas que resolvem algo parecido.'
		},
		hasSimilarSolutionDetail: {
			support: 'Ex.: planilha automatizada usada pelo Financeiro.'
		},
		dependsOnOtherAreas: {
			info: 'Indique se a solução exige participação ou aprovação de outras áreas.'
		},
		dependsOnOtherAreasDetail: {
			support: 'Ex.: Financeiro, TI, Operações.'
		},
		handlesRestrictedInfo: {
			info: 'Dados pessoais, financeiros ou sensíveis conforme a LGPD.'
		},
		handlesRestrictedInfoDetail: {
			support: 'Descreva quais dados sensíveis são tratados, sem incluir os dados em si.'
		},
		additionalNotes: {
			support: 'Opcional. Qualquer informação extra que ajude a entender a demanda.'
		}
	}
} as const satisfies Record<string, Record<string, FieldHelp>>;
