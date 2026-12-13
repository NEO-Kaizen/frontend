import { resolveApiAssetUrl } from '$lib/utils/api-assets';
import {
	fetchDuplicateDetection,
	fetchPortalConfig,
	updateAccess,
	updateAssets,
	updateCategories,
	updateDuplicateDetection,
	updateIdentity,
	updatePrioritizationWeights,
	updateStatuses,
	updateTheme
} from '$lib/config/portal-config.api';
import {
	DEFAULT_DUPLICATE_DETECTION,
	DEFAULT_PORTAL_CONFIG,
	DEFAULT_PRIORITIZATION_WEIGHTS
} from '$lib/config/portal-defaults';
import { ApiError, type Result } from '$lib/types/result';
import {
	isValidAssetFile,
	isValidAssetUrl,
	isValidCategoryName,
	isValidCategoryDescription,
	isValidStatusName,
	isValidPlatformName,
	isValidProtocolMask,
	isValidPrioritizationWeight,
	isValidHexColor,
	isValidDuplicateWindowMonths,
	areCategoryNamesUnique,
	hasActiveCategory,
	areStatusNamesUnique,
	hasActiveStatus,
	MAX_CATEGORIES,
	MAX_STATUSES,
	ASSET_FILE_RULES
} from '$lib/utils/validations';
import {
	ASSET_KEYS,
	PRIORITIZATION_CRITERIA,
	STATUS_MODES,
	STATUS_TONES
} from '$lib/types/portal-config';
import type {
	AccessSection,
	AssetKey,
	AssetsSection,
	CategoriesSection,
	DuplicateDetectionSettings,
	IdentitySection,
	PortalAssets,
	PortalCategory,
	PortalConfig,
	PortalAssetsPatch,
	PortalStatus,
	PortalStatusPayload,
	PortalTheme,
	PrioritizationWeights,
	PrioritizationWeightsSection,
	SolicitationMode,
	StatusesSection,
	StatusTone,
	StatusToneTokens,
	ThemeGradient,
	ThemeSection,
	ThemeTokens,
	UpdateAccessRequest,
	UpdateCategoriesRequest,
	UpdateIdentityRequest,
	UpdatePrioritizationWeightsRequest,
	UpdateThemeRequest
} from '$lib/types/portal-config';

// Invariante de ordem de chaves: as funções `sanitize*` reconstroem os objetos
// na mesma ordem de campos de `portal-defaults.ts`. O `SectionState` compara
// `draft` × `pristine`/defaults com `JSON.stringify` (ver
// `$lib/states/section.svelte`), e a ordem das chaves faz parte da serialização
// — reordenar um campo aqui (ou nos defaults) acusa diferença sem mudança de
// valor. Ao adicionar/mover campos, mantenha as duas ordens alinhadas.
// Carrega a configuração do portal com fallback. Nunca joga exceção para o
// layout: qualquer falha de rede ou valor inválido cai no default local por
// campo — a aplicação permanece utilizável (critério #89/#96).
export async function loadPortalConfig(fetchImpl?: typeof fetch): Promise<PortalConfig> {
	try {
		const raw = await fetchPortalConfig(fetchImpl);
		return sanitizePortalConfig(raw);
	} catch (error) {
		console.warn('[portal-config] Falha ao carregar configuração; usando defaults.', error);
		return DEFAULT_PORTAL_CONFIG;
	}
}

// Leitura autoritativa para a tela de configurações: distingue "falha ao
// carregar" de "configuração carregada". Nunca cai nos defaults — em erro
// devolve `Result` com falha para que a UI bloqueie edição/salvamento e não
// reconstrua o payload a partir dos defaults (sobrescrita acidental do backend).
export async function loadPortalConfigStrict(
	fetchImpl?: typeof fetch
): Promise<Result<PortalConfig>> {
	try {
		return { ok: true, data: sanitizePortalConfig(await fetchPortalConfig(fetchImpl)) };
	} catch (error) {
		console.warn('[portal-config] Falha autoritativa ao carregar configuração.', error);
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: error.message } };
		}
		return { ok: false, error: { message: 'Não foi possível carregar a configuração.' } };
	}
}

// Leitura autoritativa da configuração de duplicidade. A seção não está na
// projeção pública; o card precisa distinguir falha de carregamento de estado
// válido para não salvar a partir de defaults.
export async function loadDuplicateDetectionStrict(
	fetchImpl?: typeof fetch
): Promise<Result<DuplicateDetectionSettings>> {
	try {
		const parsed = parseDuplicateDetection(await fetchDuplicateDetection(fetchImpl));
		if (!parsed) {
			return {
				ok: false,
				error: { message: 'Resposta inválida da configuração de duplicidade.' }
			};
		}
		return { ok: true, data: parsed };
	} catch (error) {
		console.warn('[duplicates] Falha ao carregar configuração de duplicidade.', error);
		if (error instanceof ApiError) {
			return { ok: false, error: { status: error.status, message: error.message } };
		}
		return { ok: false, error: { message: 'Não foi possível carregar a configuração.' } };
	}
}

export function saveDuplicateDetection(
	payload: DuplicateDetectionSettings
): Promise<Result<DuplicateDetectionSettings>> {
	return persist('a detecção de duplicidade', async () => {
		const data = await updateDuplicateDetection(sanitizeDuplicateDetection(payload));
		return sanitizeDuplicateDetection(data);
	});
}

// Converte a chamada de escrita em `Result` — nunca expõe exceção à UI. A
// mensagem da API é preservada quando existe (ex.: regra de negócio com 409);
// só cai no texto genérico por seção quando a resposta não traz mensagem.
async function persist<T>(section: string, fn: () => Promise<T>): Promise<Result<T>> {
	try {
		return { ok: true, data: await fn() };
	} catch (error) {
		if (error instanceof ApiError) {
			return {
				ok: false,
				error: {
					status: error.status,
					message: error.message || `Não foi possível salvar ${section}.`
				}
			};
		}
		return { ok: false, error: { message: 'Não foi possível conectar ao servidor.' } };
	}
}

export function saveAccess(payload: UpdateAccessRequest): Promise<Result<AccessSection>> {
	return persist('o modo de acesso', async () => {
		const data = await updateAccess({
			solicitationMode: sanitizeSolicitationMode(payload.solicitationMode)
		});
		return { solicitationMode: sanitizeSolicitationMode(data.solicitationMode) };
	});
}

export function saveIdentity(payload: UpdateIdentityRequest): Promise<Result<IdentitySection>> {
	return persist('a identidade da plataforma', async () => {
		const request: UpdateIdentityRequest = {};
		if (payload.platformName !== undefined) {
			request.platformName = payload.platformName.trim();
		}
		if (payload.protocolMask !== undefined) {
			request.protocolMask = payload.protocolMask.trim();
		}

		const data = await updateIdentity(request);
		return {
			platformName: sanitizePlatformName(data.platformName),
			protocolMask: sanitizeProtocolMask(data.protocolMask)
		};
	});
}

export function saveTheme(payload: UpdateThemeRequest): Promise<Result<ThemeSection>> {
	return persist('a identidade visual', async () => {
		const data = await updateTheme({ theme: sanitizeTheme(payload.theme) });
		return { theme: sanitizeTheme(data.theme) };
	});
}

// Assets: valida localmente tipo/tamanho dos arquivos antes da rede (espelho das
// regras do contrato) e sanitiza as URLs do patch e da resposta.
export function saveAssets(
	patch: PortalAssetsPatch,
	files: Partial<Record<AssetKey, File>>
): Promise<Result<AssetsSection>> {
	for (const [key, file] of Object.entries(files) as [AssetKey, File | undefined][]) {
		if (!file) continue;

		const rule = ASSET_FILE_RULES[key];
		if (file.size > rule.maxBytes) {
			return Promise.resolve({
				ok: false,
				error: { message: 'Arquivo excede o tamanho máximo permitido.' }
			});
		}
		if (!isValidAssetFile(key, file)) {
			return Promise.resolve({
				ok: false,
				error: { message: 'Tipo de arquivo não permitido para este asset.' }
			});
		}
	}

	const sanitizedPatch: PortalAssetsPatch = {};
	for (const key of ASSET_KEYS) {
		const value = patch[key];
		if (typeof value === 'string' && isValidAssetUrl(value)) {
			sanitizedPatch[key] = value.trim();
		}
	}
	if (typeof patch.logoUsePrimaryColor === 'boolean') {
		sanitizedPatch.logoUsePrimaryColor = patch.logoUsePrimaryColor;
	}

	// O contrato exige ao menos uma parte (JSON com chaves ou arquivo); sem
	// nenhuma, não há o que persistir.
	const hasFiles = Object.values(files).some((file) => Boolean(file));
	if (Object.keys(sanitizedPatch).length === 0 && !hasFiles) {
		return Promise.resolve({
			ok: false,
			error: { message: 'Nenhuma alteração de asset válida para salvar.' }
		});
	}

	return persist('os assets', async () => {
		const data = await updateAssets(sanitizedPatch, files);
		return { assets: sanitizeAssets(data.assets) };
	});
}

export function saveCategories(
	payload: UpdateCategoriesRequest
): Promise<Result<CategoriesSection>> {
	return persist('as categorias', async () => {
		const data = await updateCategories({ categories: sanitizeCategories(payload.categories) });
		return { categories: sanitizeCategories(data.categories) };
	});
}

// 409 `core_status_locked`: o backend rejeita alteração de qualquer flag/modo
// imutável de Status de núcleo (`isPublic`, `isTerminal`, `isRestricted`,
// modos de triagem/mapeamento e `isPaused`). O código chega em
// `ApiError.code`; a mensagem técnica do backend é trocada por uma genérica —
// não dá para saber qual campo causou a recusa. O rascunho do card é
// preservado pelo `SectionState`.
const CORE_STATUS_LOCKED_CODE = 'core_status_locked';
const CORE_STATUS_LOCKED_MESSAGE = 'Não foi possível alterar este Status vital.';

export function saveStatuses(
	payload: StatusesSection,
	pristine: StatusesSection
): Promise<Result<StatusesSection>> {
	return persist('os status', async () => {
		const statuses = toStatusesPayload(sanitizeStatuses(payload.statuses), pristine.statuses);
		try {
			const data = await updateStatuses({ statuses });
			return { statuses: sanitizeStatuses(data.statuses) };
		} catch (error) {
			if (error instanceof ApiError && error.code === CORE_STATUS_LOCKED_CODE) {
				throw new ApiError(error.status, CORE_STATUS_LOCKED_MESSAGE, error.code);
			}
			throw error;
		}
	});
}

// Minimum payload de `isPaused`: só segue no PATCH quando difere do valor salvo
// (ou para Status novos, sem valor salvo). Os demais campos seguem completos.
function toStatusesPayload(
	statuses: PortalStatus[],
	pristine: PortalStatus[]
): PortalStatusPayload[] {
	return statuses.map(({ isPaused, ...status }) => {
		const saved = pristine.find((item) => item.id === status.id);
		return saved && saved.isPaused === isPaused ? status : { ...status, isPaused };
	});
}

export function savePrioritizationWeights(
	payload: UpdatePrioritizationWeightsRequest
): Promise<Result<PrioritizationWeightsSection>> {
	return persist('os pesos da priorização', async () => {
		const data = await updatePrioritizationWeights({
			prioritizationWeights: sanitizePrioritizationWeights(payload.prioritizationWeights)
		});
		return {
			prioritizationWeights: sanitizePrioritizationWeights(data.prioritizationWeights)
		};
	});
}

// Validação allowlist — apenas as chaves do contrato são lidas; nenhum
// HTML/CSS/JS vindo da API é aceito (apenas strings tipadas com formato válido).
function sanitizePortalConfig(raw: unknown): PortalConfig {
	const source = isRecord(raw) ? raw : {};
	const assets = isRecord(source.assets) ? source.assets : {};

	return {
		platformName: sanitizePlatformName(source.platformName),
		solicitationMode: sanitizeSolicitationMode(source.solicitationMode),
		protocolMask: sanitizeProtocolMask(source.protocolMask),
		theme: sanitizeTheme(source.theme),
		assets: sanitizeAssets(assets),
		categories: sanitizeCategories(source.categories),
		statuses: sanitizeStatuses(source.statuses),
		prioritizationWeights: sanitizePrioritizationWeights(source.prioritizationWeights)
	};
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function sanitizePlatformName(value: unknown): string {
	const trimmed = typeof value === 'string' ? value.trim() : '';
	return isValidPlatformName(trimmed) ? trimmed : DEFAULT_PORTAL_CONFIG.platformName;
}

function sanitizeSolicitationMode(value: unknown): SolicitationMode {
	const modes: readonly SolicitationMode[] = ['PUBLIC', 'AUTHENTICATED'];
	return typeof value === 'string' && modes.includes(value as SolicitationMode)
		? (value as SolicitationMode)
		: DEFAULT_PORTAL_CONFIG.solicitationMode;
}

function sanitizeProtocolMask(value: unknown): string {
	const trimmed = typeof value === 'string' ? value.trim() : '';
	return isValidProtocolMask(trimmed) ? trimmed : DEFAULT_PORTAL_CONFIG.protocolMask;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
	return isValidHexColor(value) ? value.toLowerCase() : fallback;
}

// Tema vindo da API ou do payload — valida cada papel das duas paletas com
// fallback por token. A API não fornece tema hoje: `theme` ausente cai nos
// defaults locais e cada chave inválida cai no default daquela chave.
function sanitizeTheme(raw: unknown): PortalTheme {
	const source = isRecord(raw) ? raw : {};
	const fallback = DEFAULT_PORTAL_CONFIG.theme;

	return {
		light: sanitizeThemeTokens(source.light, fallback.light),
		dark: sanitizeThemeTokens(source.dark, fallback.dark)
	};
}

function sanitizeThemeTokens(raw: unknown, fallback: ThemeTokens): ThemeTokens {
	const source = isRecord(raw) ? raw : {};

	return {
		background: sanitizeHexColor(source.background, fallback.background),
		surface: sanitizeHexColor(source.surface, fallback.surface),
		border: sanitizeHexColor(source.border, fallback.border),
		textPrimary: sanitizeHexColor(source.textPrimary, fallback.textPrimary),
		textSecondary: sanitizeHexColor(source.textSecondary, fallback.textSecondary),
		heading: sanitizeHexColor(source.heading, fallback.heading),
		richBlack: sanitizeHexColor(source.richBlack, fallback.richBlack),
		primary: sanitizeHexColor(source.primary, fallback.primary),
		secondary: sanitizeHexColor(source.secondary, fallback.secondary),
		tint: sanitizeHexColor(source.tint, fallback.tint),
		onPrimary: sanitizeHexColor(source.onPrimary, fallback.onPrimary),
		onDark: sanitizeHexColor(source.onDark, fallback.onDark),
		onGradient: sanitizeHexColor(source.onGradient, fallback.onGradient),
		gradient: sanitizeGradient(source.gradient, fallback.gradient),
		statuses: sanitizeStatusToneTokens(source.statuses, fallback.statuses)
	};
}

// Gradiente por paleta: `from`/`to` em hex e `angle` inteiro 0..360 (default do
// fallback quando ausente/ inválido).
function sanitizeGradient(raw: unknown, fallback: ThemeGradient): ThemeGradient {
	const source = isRecord(raw) ? raw : {};

	const angle =
		typeof source.angle === 'number' && Number.isFinite(source.angle)
			? Math.min(360, Math.max(0, Math.round(source.angle)))
			: fallback.angle;

	return {
		from: sanitizeHexColor(source.from, fallback.from),
		to: sanitizeHexColor(source.to, fallback.to),
		angle
	};
}

function sanitizeStatusToneTokens(
	raw: unknown,
	fallback: Record<StatusTone, StatusToneTokens>
): Record<StatusTone, StatusToneTokens> {
	const source = isRecord(raw) ? raw : {};
	const result = {} as Record<StatusTone, StatusToneTokens>;

	for (const tone of STATUS_TONES) {
		const toneSource = isRecord(source[tone]) ? source[tone] : {};
		const toneFallback = fallback[tone];

		result[tone] = {
			color: sanitizeHexColor(toneSource.color, toneFallback.color),
			background: sanitizeHexColor(toneSource.background, toneFallback.background),
			backgroundLocked: toneSource.backgroundLocked === true
		};
	}

	return result;
}

function sanitizeAssets(raw: unknown): PortalAssets {
	const source = isRecord(raw) ? raw : {};
	const fallback = DEFAULT_PORTAL_CONFIG.assets;

	const logoLightUrl = sanitizeAssetUrl(source.logoLightUrl, fallback.logoLightUrl);
	const avatarLightUrl = sanitizeAssetUrl(source.avatarLightUrl, fallback.avatarLightUrl);
	const loginImageLightUrl = sanitizeAssetUrl(
		source.loginImageLightUrl,
		fallback.loginImageLightUrl
	);
	const faviconLightUrl = sanitizeAssetUrl(source.faviconLightUrl, fallback.faviconLightUrl);

	// A variante escura cai para a clara quando ausente/inválida.
	return {
		logoLightUrl,
		logoDarkUrl: sanitizeAssetUrl(source.logoDarkUrl, logoLightUrl),
		logoUsePrimaryColor:
			typeof source.logoUsePrimaryColor === 'boolean'
				? source.logoUsePrimaryColor
				: fallback.logoUsePrimaryColor,
		avatarLightUrl,
		avatarDarkUrl: sanitizeAssetUrl(source.avatarDarkUrl, avatarLightUrl),
		loginImageLightUrl,
		loginImageDarkUrl: sanitizeAssetUrl(source.loginImageDarkUrl, loginImageLightUrl),
		faviconLightUrl,
		faviconDarkUrl: sanitizeAssetUrl(source.faviconDarkUrl, faviconLightUrl)
	};
}

function sanitizeAssetUrl(value: unknown, fallback: string): string {
	if (typeof value !== 'string') return fallback;

	const url = value.trim();
	// Assets públicos enviados pelo painel são servidos pela mesma URL pública
	// da API (contrato portal-config-api: `/uploads/portal/...`). A conversão
	// precisa acontecer antes de `isValidAssetUrl`, pois essa validação
	// também aceita qualquer caminho iniciado por `/`.
	if (url.startsWith('/uploads/portal/')) {
		return resolveApiAssetUrl(url) ?? fallback;
	}

	// `blob:` é aceito apenas para o preview local do mock em desenvolvimento;
	// o backend real devolve URL relativa ou http(s) (contrato portal-config-api).
	if (isValidAssetUrl(url) || url.startsWith('blob:')) return url;

	return fallback;
}

// Categorias vindas da API ou do payload — itens estruturalmente válidos com
// nome/descrição dentro dos limites e nomes únicos. Descarta cada item inválido
// em vez de derrubar a lista toda; se nada restar ou não houver ao menos uma
// ativa, cai nas categorias padrão.
function sanitizeCategories(value: unknown): PortalCategory[] {
	if (!Array.isArray(value)) return structuredClone(DEFAULT_PORTAL_CONFIG.categories);

	const categories: PortalCategory[] = [];
	for (const item of value) {
		if (!isRecord(item)) continue;

		const name = typeof item.name === 'string' ? item.name.trim() : '';
		const description = typeof item.description === 'string' ? item.description.trim() : '';
		const isActive = item.isActive === true;
		// O default do rollback pré-RF16 é permanecer listável; só um `false`
		// explícito tira a Categoria do corpus.
		const isPubliclyListable = item.isPubliclyListable !== false;

		if (
			typeof item.id === 'number' &&
			Number.isInteger(item.id) &&
			item.id > 0 &&
			isValidCategoryName(name) &&
			isValidCategoryDescription(description)
		) {
			categories.push({ id: item.id, name, description, isActive, isPubliclyListable });
		}
	}

	if (categories.length === 0) return structuredClone(DEFAULT_PORTAL_CONFIG.categories);
	if (categories.length > MAX_CATEGORIES) return structuredClone(DEFAULT_PORTAL_CONFIG.categories);
	if (!areCategoryNamesUnique(categories) || !hasActiveCategory(categories)) {
		return structuredClone(DEFAULT_PORTAL_CONFIG.categories);
	}

	return categories;
}

// Status do ciclo de vida vindos da API ou do payload — v4 (amend §2).
// Aceita alias legados `visibility/closesRequest/isTriageExit` e booleans
// legados durante rollout; emite apenas v4. Descarta item inválido; se nada
// restar, exceder limite, repetir nome, violar isCore/isRestricted ou
// nenhum ativo, cai nos defaults. Ordem de exibição = ordem do array; ordem de
// chaves espelha `portal-defaults.ts`.
function sanitizeStatuses(value: unknown): PortalStatus[] {
	if (!Array.isArray(value)) return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);

	const statuses: PortalStatus[] = [];
	for (const item of value) {
		if (!isRecord(item)) continue;

		const name = typeof item.name === 'string' ? item.name.trim() : '';
		if (
			typeof item.id !== 'number' ||
			!Number.isInteger(item.id) ||
			item.id <= 0 ||
			!isValidStatusName(name)
		) {
			continue;
		}

		const tone = sanitizeStatusTone(item.tone);
		const isActive = item.isActive !== false;

		// isCore — explícito no payload; fallback busca default pelo id para compat legado
		const defaultCore =
			DEFAULT_PORTAL_CONFIG.statuses.find((s) => s.id === item.id)?.isCore ?? false;
		const isCore = typeof item.isCore === 'boolean' ? item.isCore : defaultCore;

		// isPublic — alias visibility PUBLIC/INTERNAL
		let isPublic: boolean;
		if (typeof item.isPublic === 'boolean') {
			isPublic = item.isPublic;
		} else if (typeof item.visibility === 'string') {
			isPublic = item.visibility === 'PUBLIC';
		} else {
			isPublic = DEFAULT_PORTAL_CONFIG.statuses[0].isPublic;
		}

		// isTerminal — alias closesRequest
		let isTerminal: boolean;
		if (typeof item.isTerminal === 'boolean') {
			isTerminal = item.isTerminal;
		} else if (typeof item.closesRequest === 'boolean') {
			isTerminal = item.closesRequest;
		} else {
			isTerminal = false;
		}

		// triageMode/mappingMode — alias isTriageExit (true→conclusion_only)
		let triageMode = sanitizeStatusMode(item.triageMode);
		const mappingMode = sanitizeStatusMode(item.mappingMode);
		if (item.triageMode === undefined && typeof item.isTriageExit === 'boolean') {
			if (item.isTriageExit === true && triageMode === 'none') triageMode = 'conclusion_only';
		}

		const isRestricted = item.isRestricted === true;

		// isPaused (RF13) — ausente ou inválido vira `false` na leitura.
		const isPaused = item.isPaused === true;
		// Allowlist do corpus (RF16) — o default do banco é `true`; só um
		// `false` explícito tira o Status do corpus.
		const isDuplicateCorpusEligible = item.isDuplicateCorpusEligible !== false;

		statuses.push({
			id: item.id,
			name,
			isCore,
			isPublic,
			isTerminal,
			isPaused,
			isDuplicateCorpusEligible,
			triageMode,
			mappingMode,
			isRestricted,
			tone,
			isActive
		});
	}

	if (statuses.length === 0) return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
	if (statuses.length > MAX_STATUSES) return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
	if (!areStatusNamesUnique(statuses)) return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
	if (!hasActiveStatus(statuses)) return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
	// Guards v4: isCore não desativa; isRestricted só com none/none
	if (statuses.some((s) => s.isCore && !s.isActive))
		return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);
	if (statuses.some((s) => s.isRestricted && (s.triageMode !== 'none' || s.mappingMode !== 'none')))
		return structuredClone(DEFAULT_PORTAL_CONFIG.statuses);

	return statuses;
}

function sanitizeStatusMode(value: unknown): import('$lib/types/portal-config').StatusMode {
	return typeof value === 'string' && (STATUS_MODES as readonly string[]).includes(value)
		? (value as import('$lib/types/portal-config').StatusMode)
		: 'none';
}

function sanitizeStatusTone(value: unknown): StatusTone {
	return typeof value === 'string' && STATUS_TONES.includes(value as StatusTone)
		? (value as StatusTone)
		: DEFAULT_PORTAL_CONFIG.statuses[0].tone;
}

// Pesos de priorização vindos da API ou do payload — apenas as chaves da
// allowlist (PRIORITIZATION_CRITERIA) são lidas; cada peso precisa ser um inteiro
// de 1 a 10. Chave ausente ou valor inválido cai no default (1).
function sanitizePrioritizationWeights(value: unknown): PrioritizationWeights {
	const source = isRecord(value) ? value : {};
	const weights = {} as PrioritizationWeights;

	for (const criterion of PRIORITIZATION_CRITERIA) {
		weights[criterion] = isValidPrioritizationWeight(source[criterion])
			? (source[criterion] as number)
			: DEFAULT_PRIORITIZATION_WEIGHTS[criterion];
	}

	return weights;
}

// Resposta da API de duplicidade — os dois campos são obrigatórios. A leitura
// autoritativa rejeita o payload inteiro em vez de mascarar um estado inválido
// com os defaults da tela.
function parseDuplicateDetection(value: unknown): DuplicateDetectionSettings | null {
	if (!isRecord(value)) return null;

	const { enabled, completedWindowMonths } = value;
	if (typeof enabled !== 'boolean' || !isValidDuplicateWindowMonths(completedWindowMonths)) {
		return null;
	}

	return { enabled, completedWindowMonths };
}

// Normalização do payload de escrita/retorno: a UI só produz valores válidos,
// mas cada campo inválido que escape cai no default local antes do PATCH.
function sanitizeDuplicateDetection(value: unknown): DuplicateDetectionSettings {
	const source = isRecord(value) ? value : {};

	return {
		enabled:
			typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_DUPLICATE_DETECTION.enabled,
		completedWindowMonths: isValidDuplicateWindowMonths(source.completedWindowMonths)
			? source.completedWindowMonths
			: DEFAULT_DUPLICATE_DETECTION.completedWindowMonths
	};
}
