import {
	CATEGORY_OPTIONS,
	CRITICALITY_OPTIONS,
	FREQUENCY_OPTIONS,
	IMPACT_OPTIONS,
	REQUEST_TYPE_OPTIONS
} from '$lib/types/request';
import type {
	Criticality,
	Frequency,
	OperationalImpact,
	RequestCategory,
	RequestType,
	UpdateRequesterRequestPayload,
	YesNoDetail
} from '$lib/types/request';
import { validatePendingAttachmentFile } from '$lib/pendency/pending-attachments';
import type { RequesterRequestDetails } from '$lib/types/requester-tracking';
import { isFutureOrToday, isRequired, isValidDate, parseNumber } from '$lib/utils/validations';

export interface RequesterEditDraft {
	requester: {
		area: string;
		department: string;
		manager: string;
		additionalContact: string;
	};
	demand: {
		title: string;
		requestType: string;
		category: string;
		processName: string;
		description: string;
		problem: string;
		expectedResult: string;
		justification: string;
	};
	operational: {
		processDescription: string;
		processSteps: string;
		systemsUsed: string;
		executionFrequency: string;
		volumetry: string;
		peopleInvolved: string;
		averageExecutionTime: string;
		monthlyEffortHours: string;
		hasManualControls: YesNoDetail | undefined;
		mainRisks: string;
		clientImpact: string;
		operationalImpact: string;
		desiredDeadline: string;
		perceivedCriticality: string;
	};
	complementary: {
		hasProcessDocumentation: YesNoDetail | undefined;
		hasSimilarSolution: YesNoDetail | undefined;
		dependsOnOtherAreas: YesNoDetail | undefined;
		handlesRestrictedInfo: YesNoDetail | undefined;
		additionalNotes: string;
	};
	schedulePreferences?: string[];
	newAttachments?: File[];
	removeAttachmentIds?: string[];
	originalSchedulePreferences?: string[];
	existingAttachmentCount?: number;
}

const DETAIL_SUFFIX = 'Detail';
export const MAX_REQUEST_ATTACHMENTS = 5;

const YES_NO_PATHS = new Set([
	'operational.hasManualControls',
	'complementary.hasProcessDocumentation',
	'complementary.hasSimilarSolution',
	'complementary.dependsOnOtherAreas',
	'complementary.handlesRestrictedInfo'
]);

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function toDraftNumber(value: number | null | undefined): string {
	return value === null || value === undefined ? '' : String(value);
}

function detailOf(value: unknown): string {
	return typeof value === 'string' ? value : '';
}

function getByPath(root: unknown, path: string): unknown {
	return path.split('.').reduce<unknown>((acc, key) => {
		if (typeof acc !== 'object' || acc === null) return undefined;
		return (acc as Record<string, unknown>)[key];
	}, root);
}

function setByPath(root: Record<string, unknown>, path: string, value: unknown): void {
	const keys = path.split('.');
	let node = root;

	for (let i = 0; i < keys.length - 1; i++) {
		const next = node[keys[i]];

		if (typeof next !== 'object' || next === null) {
			const created: Record<string, unknown> = {};
			node[keys[i]] = created;
			node = created;
		} else {
			node = next as Record<string, unknown>;
		}
	}

	node[keys[keys.length - 1]] = value;
}

function matchesOption<T extends string>(
	value: string,
	options: readonly { value: T }[]
): value is T {
	return options.some((option) => option.value === value);
}

function isISODate(value: string): boolean {
	if (!ISO_DATE_PATTERN.test(value) || !isValidDate(value)) return false;

	const [year, month, day] = value.split('-').map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));

	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	);
}

function todayAsISODate(): string {
	const today = new Date();
	return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
}

function sameSchedulePreferences(current: readonly string[], previous: readonly string[]): boolean {
	const sortedCurrent = [...current].sort();
	const sortedPrevious = [...previous].sort();
	return (
		sortedCurrent.length === sortedPrevious.length &&
		sortedCurrent.every((preference, index) => preference === sortedPrevious[index])
	);
}

function schedulePreferenceError(value: string): string | null {
	if (!value) return 'Informe a data e a hora no formato DD/MM/AAAA HH:MM';

	const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d$/.exec(
		value
	);
	if (!match) return 'Data e hora inválidas. Use o formato DD/MM/AAAA HH:MM';

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
	const daysPerMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

	return day <= daysPerMonth[month - 1] ? null : 'Horário inexistente no calendário.';
}

function validateNewAttachments(files: File[], existingAttachmentCount: number): string | null {
	if (files.length > 0 && existingAttachmentCount + files.length > MAX_REQUEST_ATTACHMENTS) {
		return `Máximo de ${MAX_REQUEST_ATTACHMENTS} anexos por solicitação.`;
	}

	for (const file of files) {
		const message = validatePendingAttachmentFile(file, { occupiedCount: 0 });
		if (message) return message;
	}

	return null;
}

export function queueRequesterEditAttachments(
	currentFiles: File[],
	selectedFiles: File[],
	existingAttachmentCount: number
): { files: File[]; error: string | null } {
	const availableSlots = Math.max(
		0,
		MAX_REQUEST_ATTACHMENTS - existingAttachmentCount - currentFiles.length
	);
	const acceptedFiles = selectedFiles.slice(0, availableSlots);
	const files = [...currentFiles, ...acceptedFiles];
	const error =
		acceptedFiles.length < selectedFiles.length
			? `Máximo de ${MAX_REQUEST_ATTACHMENTS} anexos por solicitação.`
			: validateNewAttachments(files, existingAttachmentCount);

	return { files, error };
}

function requiredMessage(): string {
	return 'Campo obrigatório.';
}

function maxLengthMessage(limit: number): string {
	return `Máximo de ${limit} caracteres.`;
}

function validateRequiredText(
	errors: Record<string, string>,
	path: string,
	value: string,
	limit: number
): void {
	const trimmed = value.trim();

	if (!trimmed) {
		errors[path] = requiredMessage();
		return;
	}

	if (trimmed.length > limit) {
		errors[path] = maxLengthMessage(limit);
	}
}

function validateOptionalText(
	errors: Record<string, string>,
	path: string,
	value: string,
	limit: number
): void {
	const trimmed = value.trim();

	if (!trimmed) return;

	if (trimmed.length > limit) {
		errors[path] = maxLengthMessage(limit);
	}
}

function validateOptionField<T extends string>(
	errors: Record<string, string>,
	path: string,
	value: string,
	options: readonly { value: T }[],
	invalidMessage: string,
	maxLength?: number
): void {
	const trimmed = value.trim();

	if (!trimmed) {
		errors[path] = requiredMessage();
		return;
	}

	if (maxLength !== undefined && trimmed.length > maxLength) {
		errors[path] = maxLengthMessage(maxLength);
		return;
	}

	if (!matchesOption(trimmed, options)) {
		errors[path] = invalidMessage;
	}
}

function validateYesNoDetail(
	errors: Record<string, string>,
	path: string,
	value: YesNoDetail | undefined,
	required: boolean,
	detailMessage: string
): void {
	if (value === undefined) {
		if (required) errors[path] = requiredMessage();
		return;
	}

	if (value === false) return;

	if (!isRequired(value)) {
		errors[`${path}${DETAIL_SUFFIX}`] = detailMessage;
	}
}

function toPayloadYesNo(value: YesNoDetail | undefined): YesNoDetail | undefined {
	if (value === undefined) return undefined;
	if (value === false) return false;

	const trimmed = value.trim();

	return trimmed ? trimmed : undefined;
}

function normalizeYesNoForComparison(
	value: YesNoDetail | undefined
): YesNoDetail | null | undefined {
	if (value === undefined) return undefined;
	if (value === false) return false;

	return value.trim();
}

function normalizeDraftForComparison(draft: RequesterEditDraft, includeSchedulePreferences = true) {
	const { requester, demand, operational, complementary } = draft;

	return {
		requester: {
			area: requester.area.trim(),
			department: requester.department.trim(),
			manager: requester.manager.trim(),
			additionalContact: requester.additionalContact.trim()
		},
		demand: {
			title: demand.title.trim(),
			requestType: demand.requestType.trim(),
			category: demand.category.trim(),
			processName: demand.processName.trim(),
			description: demand.description.trim(),
			problem: demand.problem.trim(),
			expectedResult: demand.expectedResult.trim(),
			justification: demand.justification.trim()
		},
		operational: {
			processDescription: operational.processDescription.trim(),
			processSteps: operational.processSteps.trim(),
			systemsUsed: operational.systemsUsed.trim(),
			executionFrequency: operational.executionFrequency.trim(),
			volumetry: operational.volumetry.trim(),
			peopleInvolved: parseNumber(operational.peopleInvolved),
			averageExecutionTime: operational.averageExecutionTime.trim(),
			monthlyEffortHours: parseNumber(operational.monthlyEffortHours),
			hasManualControls: normalizeYesNoForComparison(operational.hasManualControls),
			mainRisks: operational.mainRisks.trim(),
			clientImpact: operational.clientImpact.trim(),
			operationalImpact: operational.operationalImpact.trim(),
			desiredDeadline: operational.desiredDeadline.trim(),
			perceivedCriticality: operational.perceivedCriticality.trim()
		},
		complementary: {
			hasProcessDocumentation: normalizeYesNoForComparison(complementary.hasProcessDocumentation),
			hasSimilarSolution: normalizeYesNoForComparison(complementary.hasSimilarSolution),
			dependsOnOtherAreas: normalizeYesNoForComparison(complementary.dependsOnOtherAreas),
			handlesRestrictedInfo: normalizeYesNoForComparison(complementary.handlesRestrictedInfo),
			additionalNotes: complementary.additionalNotes.trim()
		},
		...(includeSchedulePreferences && draft.schedulePreferences !== undefined
			? { schedulePreferences: [...draft.schedulePreferences].sort() }
			: {}),
		...(draft.newAttachments && draft.newAttachments.length > 0
			? {
					newAttachments: draft.newAttachments.map((file) => ({
						name: file.name,
						type: file.type,
						size: file.size,
						lastModified: file.lastModified
					}))
				}
			: {}),
		...(draft.removeAttachmentIds && draft.removeAttachmentIds.length > 0
			? { removeAttachmentIds: [...draft.removeAttachmentIds].sort() }
			: {})
	};
}

export function toRequesterEditDraft(details: RequesterRequestDetails): RequesterEditDraft {
	return {
		requester: {
			area: details.requester.area ?? '',
			department: details.requester.department ?? '',
			manager: details.requester.manager ?? '',
			additionalContact: details.requester.additionalContact ?? ''
		},
		demand: {
			title: details.demand.title ?? '',
			requestType: details.demand.requestType ?? '',
			category: details.demand.category ?? '',
			processName: details.demand.processName ?? '',
			description: details.demand.description ?? '',
			problem: details.demand.problem ?? '',
			expectedResult: details.demand.expectedResult ?? '',
			justification: details.demand.justification ?? ''
		},
		operational: {
			processDescription: details.operational.processDescription ?? '',
			processSteps: details.operational.processSteps ?? '',
			systemsUsed: details.operational.systemsUsed ?? '',
			executionFrequency: details.operational.executionFrequency ?? '',
			volumetry: details.operational.volumetry ?? '',
			peopleInvolved: toDraftNumber(details.operational.peopleInvolved),
			averageExecutionTime: details.operational.averageExecutionTime ?? '',
			monthlyEffortHours: toDraftNumber(details.operational.monthlyEffortHours),
			hasManualControls: details.operational.hasManualControls ?? '',
			mainRisks: details.operational.mainRisks ?? '',
			clientImpact: details.operational.clientImpact ?? '',
			operationalImpact: details.operational.operationalImpact ?? '',
			desiredDeadline: details.operational.desiredDeadline ?? '',
			perceivedCriticality: details.operational.perceivedCriticality ?? ''
		},
		complementary: {
			hasProcessDocumentation: details.complementary?.hasProcessDocumentation,
			hasSimilarSolution: details.complementary?.hasSimilarSolution,
			dependsOnOtherAreas: details.complementary?.dependsOnOtherAreas,
			handlesRestrictedInfo: details.complementary?.handlesRestrictedInfo,
			additionalNotes: details.complementary?.additionalNotes ?? ''
		},
		schedulePreferences: [...(details.schedulePreferences ?? [])],
		newAttachments: [],
		removeAttachmentIds: [],
		originalSchedulePreferences: [...(details.schedulePreferences ?? [])],
		existingAttachmentCount: details.attachments.length
	};
}

export function applyRequesterFieldChange(
	draft: RequesterEditDraft,
	path: string,
	value: string
): void {
	const root = draft as unknown as Record<string, unknown>;

	if (path.endsWith(DETAIL_SUFFIX)) {
		setByPath(root, path.slice(0, -DETAIL_SUFFIX.length), value);
		return;
	}

	if (YES_NO_PATHS.has(path)) {
		const currentDetail = detailOf(getByPath(root, path));

		if (value === 'Não') {
			setByPath(root, path, false);
		} else if (value === 'Sim') {
			setByPath(root, path, currentDetail);
		} else {
			setByPath(root, path, undefined);
		}

		return;
	}

	setByPath(root, path, value);
}

export function validateRequesterEditDraft(
	draft: RequesterEditDraft,
	originalDesiredDeadline: string
): Record<string, string> {
	const errors: Record<string, string> = {};
	const { requester, demand, operational, complementary } = draft;

	validateRequiredText(errors, 'requester.area', requester.area, 100);
	validateOptionalText(errors, 'requester.department', requester.department, 100);
	validateRequiredText(errors, 'requester.manager', requester.manager, 150);
	validateOptionalText(errors, 'requester.additionalContact', requester.additionalContact, 100);

	validateRequiredText(errors, 'demand.title', demand.title, 150);
	validateOptionField(
		errors,
		'demand.requestType',
		demand.requestType,
		REQUEST_TYPE_OPTIONS,
		'Selecione um tipo de solicitação válido.',
		80
	);
	validateOptionField(
		errors,
		'demand.category',
		demand.category,
		CATEGORY_OPTIONS,
		'Selecione uma categoria válida.'
	);
	validateRequiredText(errors, 'demand.processName', demand.processName, 150);
	validateRequiredText(errors, 'demand.description', demand.description, 4000);
	validateRequiredText(errors, 'demand.problem', demand.problem, 4000);
	validateRequiredText(errors, 'demand.expectedResult', demand.expectedResult, 4000);
	validateRequiredText(errors, 'demand.justification', demand.justification, 4000);

	validateRequiredText(
		errors,
		'operational.processDescription',
		operational.processDescription,
		4000
	);
	validateRequiredText(errors, 'operational.processSteps', operational.processSteps, 4000);
	validateRequiredText(errors, 'operational.systemsUsed', operational.systemsUsed, 255);
	validateOptionField(
		errors,
		'operational.executionFrequency',
		operational.executionFrequency,
		FREQUENCY_OPTIONS,
		'Selecione uma frequência válida.',
		50
	);
	validateRequiredText(errors, 'operational.volumetry', operational.volumetry, 100);

	const peopleInvolved = parseNumber(operational.peopleInvolved);
	if (peopleInvolved === null) {
		errors['operational.peopleInvolved'] = 'Informe o número de pessoas envolvidas.';
	} else if (!Number.isInteger(peopleInvolved) || peopleInvolved < 1) {
		errors['operational.peopleInvolved'] = 'Informe um número inteiro maior ou igual a 1.';
	}

	validateRequiredText(
		errors,
		'operational.averageExecutionTime',
		operational.averageExecutionTime,
		60
	);

	const monthlyEffortHours = parseNumber(operational.monthlyEffortHours);
	if (monthlyEffortHours === null) {
		errors['operational.monthlyEffortHours'] = 'Informe o esforço mensal em horas.';
	} else if (monthlyEffortHours < 0) {
		errors['operational.monthlyEffortHours'] = 'Informe um número maior ou igual a 0.';
	}

	validateYesNoDetail(
		errors,
		'operational.hasManualControls',
		operational.hasManualControls,
		true,
		'Descreva os controles manuais existentes.'
	);

	validateRequiredText(errors, 'operational.mainRisks', operational.mainRisks, 2000);
	validateRequiredText(errors, 'operational.clientImpact', operational.clientImpact, 2000);
	validateOptionField(
		errors,
		'operational.operationalImpact',
		operational.operationalImpact,
		IMPACT_OPTIONS,
		'Selecione um impacto operacional válido.'
	);

	const desiredDeadline = operational.desiredDeadline.trim();
	if (!desiredDeadline) {
		errors['operational.desiredDeadline'] = 'Informe o prazo desejado.';
	} else if (!isISODate(desiredDeadline)) {
		errors['operational.desiredDeadline'] = 'Informe uma data válida no formato AAAA-MM-DD.';
	} else if (
		desiredDeadline !== originalDesiredDeadline.slice(0, 10) &&
		!isFutureOrToday(desiredDeadline, todayAsISODate())
	) {
		errors['operational.desiredDeadline'] = 'Informe uma data igual ou posterior a hoje.';
	}

	validateOptionField(
		errors,
		'operational.perceivedCriticality',
		operational.perceivedCriticality,
		CRITICALITY_OPTIONS,
		'Selecione uma criticidade válida.'
	);

	validateYesNoDetail(
		errors,
		'complementary.hasProcessDocumentation',
		complementary.hasProcessDocumentation,
		false,
		'Detalhe a documentação do processo.'
	);
	validateYesNoDetail(
		errors,
		'complementary.hasSimilarSolution',
		complementary.hasSimilarSolution,
		false,
		'Descreva a solução semelhante.'
	);
	validateYesNoDetail(
		errors,
		'complementary.dependsOnOtherAreas',
		complementary.dependsOnOtherAreas,
		false,
		'Informe as áreas envolvidas.'
	);
	validateYesNoDetail(
		errors,
		'complementary.handlesRestrictedInfo',
		complementary.handlesRestrictedInfo,
		false,
		'Detalhe as informações restritas.'
	);
	validateOptionalText(
		errors,
		'complementary.additionalNotes',
		complementary.additionalNotes,
		2000
	);

	if (draft.schedulePreferences !== undefined) {
		const originalPreferences = draft.originalSchedulePreferences ?? [];
		const preferencesChanged = !sameSchedulePreferences(
			draft.schedulePreferences,
			originalPreferences
		);
		const now = new Date();
		if (draft.schedulePreferences.length === 0 && preferencesChanged) {
			errors.schedulePreferences = 'Selecione pelo menos 1 opção de horário.';
		} else if (draft.schedulePreferences.length > 3) {
			errors.schedulePreferences = 'Máximo de 3 opções de horário.';
		} else if (draft.schedulePreferences.length > 0) {
			if (new Set(draft.schedulePreferences).size !== draft.schedulePreferences.length) {
				errors.schedulePreferences = 'Horários duplicados não são permitidos.';
			}
			draft.schedulePreferences.forEach((preference, index) => {
				const message = schedulePreferenceError(preference);
				if (message) {
					errors[`schedulePreferences.${index}`] = message;
				} else if (
					!originalPreferences.includes(preference) &&
					// `datetime-local` has no zone; parsing uses the browser's local time.
					new Date(preference).getTime() <= now.getTime()
				) {
					errors[`schedulePreferences.${index}`] = 'Escolha uma data e hora posteriores às atuais';
				}
			});
		}
	}

	if (draft.newAttachments !== undefined) {
		const activeExistingCount = Math.max(
			0,
			(draft.existingAttachmentCount ?? 0) - (draft.removeAttachmentIds?.length ?? 0)
		);
		const fileValidation = validateNewAttachments(draft.newAttachments, activeExistingCount);
		if (fileValidation) errors.attachments = fileValidation;
	}

	return errors;
}

export function validateRequesterEditField(
	draft: RequesterEditDraft,
	path: string,
	originalDesiredDeadline: string
): Record<string, string> {
	const allErrors = validateRequesterEditDraft(draft, originalDesiredDeadline);
	const keys = path.endsWith(DETAIL_SUFFIX)
		? [path, path.slice(0, -DETAIL_SUFFIX.length)]
		: [path, `${path}${DETAIL_SUFFIX}`];
	const errors: Record<string, string> = {};

	for (const key of keys) {
		const message = allErrors[key];
		if (message) errors[key] = message;
	}

	return errors;
}

export function isRequesterDraftDirty(
	draft: RequesterEditDraft,
	original: RequesterRequestDetails
): boolean {
	const includeSchedulePreferences = draft.schedulePreferences !== undefined;
	const normalizedDraft = normalizeDraftForComparison(draft, includeSchedulePreferences);
	const normalizedOriginal = normalizeDraftForComparison(
		toRequesterEditDraft(original),
		includeSchedulePreferences
	);

	return JSON.stringify(normalizedDraft) !== JSON.stringify(normalizedOriginal);
}

function buildComplementary(
	draft: RequesterEditDraft
): UpdateRequesterRequestPayload['complementary'] {
	const source = draft.complementary;
	const hasProcessDocumentation = toPayloadYesNo(source.hasProcessDocumentation);
	const hasSimilarSolution = toPayloadYesNo(source.hasSimilarSolution);
	const dependsOnOtherAreas = toPayloadYesNo(source.dependsOnOtherAreas);
	const handlesRestrictedInfo = toPayloadYesNo(source.handlesRestrictedInfo);
	const additionalNotes = source.additionalNotes.trim() || undefined;

	const hasContent =
		hasProcessDocumentation !== undefined ||
		hasSimilarSolution !== undefined ||
		dependsOnOtherAreas !== undefined ||
		handlesRestrictedInfo !== undefined ||
		additionalNotes !== undefined;

	if (!hasContent) return undefined;

	return {
		...(hasProcessDocumentation !== undefined ? { hasProcessDocumentation } : {}),
		...(hasSimilarSolution !== undefined ? { hasSimilarSolution } : {}),
		...(dependsOnOtherAreas !== undefined ? { dependsOnOtherAreas } : {}),
		...(handlesRestrictedInfo !== undefined ? { handlesRestrictedInfo } : {}),
		...(additionalNotes !== undefined ? { additionalNotes } : {})
	};
}

export function toRequesterUpdatePayload(
	draft: RequesterEditDraft,
	original: RequesterRequestDetails
): UpdateRequesterRequestPayload {
	void original;

	const { requester, demand, operational } = draft;
	const schedulePreferencesChanged =
		draft.schedulePreferences !== undefined &&
		!sameSchedulePreferences(draft.schedulePreferences, original.schedulePreferences ?? []);
	const hasManualControls =
		operational.hasManualControls === false ? false : (operational.hasManualControls ?? '').trim();
	const complementary = buildComplementary(draft);

	return {
		requester: {
			area: requester.area.trim(),
			department: requester.department.trim() || undefined,
			manager: requester.manager.trim(),
			additionalContact: requester.additionalContact.trim() || undefined
		},
		demand: {
			title: demand.title.trim(),
			requestType: demand.requestType.trim() as RequestType,
			category: demand.category.trim() as RequestCategory,
			processName: demand.processName.trim(),
			description: demand.description.trim(),
			problem: demand.problem.trim(),
			expectedResult: demand.expectedResult.trim(),
			justification: demand.justification.trim()
		},
		operational: {
			processDescription: operational.processDescription.trim(),
			processSteps: operational.processSteps.trim(),
			systemsUsed: operational.systemsUsed.trim(),
			executionFrequency: operational.executionFrequency.trim() as Frequency,
			volumetry: operational.volumetry.trim(),
			peopleInvolved: parseNumber(operational.peopleInvolved) ?? 0,
			averageExecutionTime: operational.averageExecutionTime.trim(),
			monthlyEffortHours: parseNumber(operational.monthlyEffortHours) ?? 0,
			hasManualControls,
			mainRisks: operational.mainRisks.trim(),
			clientImpact: operational.clientImpact.trim(),
			operationalImpact: operational.operationalImpact.trim() as OperationalImpact,
			desiredDeadline: operational.desiredDeadline.trim(),
			perceivedCriticality: operational.perceivedCriticality.trim() as Criticality
		},
		...(complementary ? { complementary } : {}),
		...(schedulePreferencesChanged && draft.schedulePreferences !== undefined
			? { schedulePreferences: [...draft.schedulePreferences] }
			: {}),
		...(draft.removeAttachmentIds && draft.removeAttachmentIds.length > 0
			? { removeAttachmentIds: [...draft.removeAttachmentIds] }
			: {})
	};
}
