<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import Button from '$lib/components/Button.svelte';
	import FilterSelect from '$lib/components/FilterSelect.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { fetchIbgeMunicipalities, type IbgeMunicipality } from '$lib/api/ibge.api';
	import { formatSlaTime } from '$lib/utils/sla-format';
	import {
		SLA_FEDERATION_UNITS,
		SLA_FEDERATION_UNIT_BY_IBGE_PREFIX,
		SLA_FEDERATION_UNIT_CODES,
		SLA_FEDERATION_UNIT_LABELS,
		SLA_HOLIDAY_SCOPES,
		SLA_HOLIDAY_SCOPE_LABELS,
		SLA_WEEKDAY_LABELS,
		type SlaCalendar,
		type SlaCalendarInterval,
		type SlaFederationUnit,
		type SlaHoliday,
		type SlaHolidayScope
	} from '$lib/types/sla-policy';
	import { isSlaFederationUnit, isValidSlaTime } from '$lib/utils/validations';

	interface Props {
		calendar: SlaCalendar;
		disabled?: boolean;
		onchange: (calendar: SlaCalendar) => void;
		timezones?: string[];
		timezonesLoading?: boolean;
		timezonesError?: string | null;
	}

	let {
		calendar,
		disabled = false,
		onchange,
		timezones = [],
		timezonesLoading = false,
		timezonesError = null
	}: Props = $props();

	const uid = $props.id();

	type HolidayField = 'date' | 'name' | 'scope' | 'scopeValue' | 'description';
	const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

	const activeDays = $derived(
		new SvelteSet(calendar.intervals.map((interval) => interval.weekday))
	);
	const weekdayRows = $derived(
		WEEKDAYS.map((weekday) => ({
			weekday,
			label: SLA_WEEKDAY_LABELS[weekday] ?? String(weekday),
			entries: calendar.intervals
				.map((interval, index) => ({ interval, index }))
				.filter((entry) => entry.interval.weekday === weekday)
		}))
	);

	// O fuso atual vem primeiro para permanecer sempre selecionável, mesmo
	// quando a lista do servidor omite o valor ou falha ao carregar.
	const timezoneOptions = $derived(
		[...new Set([calendar.timezone, ...timezones])].filter(
			(timezone): timezone is string => typeof timezone === 'string' && timezone.trim() !== ''
		)
	);

	// Rótulo amigável na UI, identificador IANA preservado no valor da API.
	const timezoneSelectOptions = $derived(
		timezoneOptions.map((timezone) => ({ value: timezone, label: timezone.replace(/_/g, ' ') }))
	);

	const invalidTimes = new SvelteSet<string>();

	let municipalities = $state<IbgeMunicipality[]>([]);
	let municipalitiesStatus = $state<'idle' | 'loading' | 'loaded' | 'error'>('idle');
	const municipalityCodes = $derived(
		new Set(municipalities.map((municipality) => municipality.code))
	);
	const municipalUfByHoliday = new SvelteMap<number, string>();

	function ensureMunicipalitiesLoaded(): void {
		if (municipalitiesStatus !== 'idle') return;
		municipalitiesStatus = 'loading';
		const timeoutId = setTimeout(() => {
			if (municipalitiesStatus === 'loading') municipalitiesStatus = 'error';
		}, 15_000);
		fetchIbgeMunicipalities()
			.then((list) => {
				clearTimeout(timeoutId);
				municipalities = list;
				municipalitiesStatus = 'loaded';
			})
			.catch(() => {
				clearTimeout(timeoutId);
				if (municipalitiesStatus === 'loading') municipalitiesStatus = 'error';
			});
	}

	onMount(() => {
		if (calendar.holidays.some((h) => h.scope === 'municipal')) ensureMunicipalitiesLoaded();
	});

	function snapshot(): SlaCalendar {
		return $state.snapshot(calendar) as SlaCalendar;
	}

	function updateIntervals(intervals: SlaCalendar['intervals']): void {
		onchange({ ...snapshot(), intervals });
	}

	function updateHolidays(holidays: SlaHoliday[]): void {
		onchange({
			...snapshot(),
			holidays: holidays.map((holiday) =>
				holiday.scope === 'national' ? { ...holiday, scopeValue: null } : holiday
			)
		});
	}

	function updateInterval(index: number, field: 'startTime' | 'endTime', value: string): void {
		const intervals = snapshot().intervals.map((interval, position) =>
			position === index ? { ...interval, [field]: value } : interval
		);
		updateIntervals(intervals as SlaCalendarInterval[]);
	}

	function timeKey(index: number, field: 'startTime' | 'endTime'): string {
		return `${index}:${field}`;
	}

	function normalizeTime(index: number, field: 'startTime' | 'endTime', value: string): void {
		const trimmed = value.trim();
		const formatted = trimmed === '' ? '' : formatSlaTime(trimmed);
		updateInterval(index, field, formatted);
		const key = timeKey(index, field);
		if (isValidSlaTime(formatted)) {
			invalidTimes.delete(key);
		} else {
			invalidTimes.add(key);
		}
	}

	function addInterval(weekday: number): void {
		updateIntervals([...snapshot().intervals, { weekday, startTime: '09:00', endTime: '18:00' }]);
	}

	function toggleDay(weekday: number): void {
		invalidTimes.clear();
		if (activeDays.has(weekday)) {
			updateIntervals(snapshot().intervals.filter((interval) => interval.weekday !== weekday));
			return;
		}
		addInterval(weekday);
	}

	function removeInterval(index: number): void {
		invalidTimes.clear();
		updateIntervals(snapshot().intervals.filter((_, position) => position !== index));
	}

	function updateHoliday(
		index: number,
		field: HolidayField,
		value: string | SlaHolidayScope | null
	): void {
		const holidays = snapshot().holidays.map((holiday, position) =>
			position === index ? { ...holiday, [field]: value } : holiday
		);
		updateHolidays(holidays as SlaHoliday[]);
	}

	function changeHolidayScope(index: number, scope: SlaHolidayScope): void {
		if (scope !== 'municipal') municipalUfByHoliday.delete(index);
		if (scope === 'municipal') ensureMunicipalitiesLoaded();
		const holidays = snapshot().holidays.map((holiday, position) =>
			position === index ? { ...holiday, scope, scopeValue: null } : holiday
		);
		updateHolidays(holidays);
	}

	function addHoliday(): void {
		updateHolidays([
			...snapshot().holidays,
			{ date: '', name: '', scope: 'national', scopeValue: null, description: null }
		]);
	}

	function removeHoliday(index: number): void {
		updateHolidays(snapshot().holidays.filter((_, position) => position !== index));
		municipalUfByHoliday.clear();
	}
</script>

<div class="calendar-editor">
	<div class="calendar-top">
		<div class="field timezone-field">
			<FilterSelect
				options={timezoneSelectOptions}
				value={calendar.timezone}
				label="Fuso horário"
				ariaLabel="Fuso horário"
				placeholder="Buscar fuso horário"
				{disabled}
				onchange={(value) => onchange({ ...snapshot(), timezone: value })}
			/>
			{#if timezonesLoading}
				<p class="field-hint" aria-live="polite">Carregando fusos horários…</p>
			{:else if timezonesError}
				<p id="{uid}-timezone-hint" class="field-hint error">
					{timezonesError} Mantido o fuso atual.
				</p>
			{/if}
		</div>
	</div>

	<div class="weekdays">
		{#each weekdayRows as row (row.weekday)}
			<div class={['weekday-row', { off: row.entries.length === 0 }]}>
				<div class="day-cell">
					<input
						type="checkbox"
						class="switch"
						checked={activeDays.has(row.weekday)}
						{disabled}
						onchange={() => toggleDay(row.weekday)}
						aria-label={`Atendimento ${row.label}`}
					/>
					<span class="day-name">{row.label}</span>
				</div>

				<div class="intervals">
					{#each row.entries as entry, position (entry.index)}
						<span class="interval-chip">
							<input
								class="time"
								type="text"
								inputmode="numeric"
								maxlength="5"
								pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
								placeholder="00:00"
								value={formatSlaTime(entry.interval.startTime)}
								{disabled}
								oninput={(event) => {
									const value = event.currentTarget.value;
									updateInterval(entry.index, 'startTime', value);
									if (isValidSlaTime(value)) {
										invalidTimes.delete(timeKey(entry.index, 'startTime'));
									}
								}}
								onblur={(event) =>
									normalizeTime(entry.index, 'startTime', event.currentTarget.value)}
								aria-label={`Início do intervalo de ${row.label} (${position + 1})`}
								aria-invalid={invalidTimes.has(timeKey(entry.index, 'startTime'))
									? 'true'
									: undefined}
								aria-describedby={invalidTimes.has(timeKey(entry.index, 'startTime'))
									? `${uid}-time-hint`
									: undefined}
							/>
							<span class="dash" aria-hidden="true">–</span>
							<input
								class="time"
								type="text"
								inputmode="numeric"
								maxlength="5"
								pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
								placeholder="00:00"
								value={formatSlaTime(entry.interval.endTime)}
								{disabled}
								oninput={(event) => {
									const value = event.currentTarget.value;
									updateInterval(entry.index, 'endTime', value);
									if (isValidSlaTime(value)) {
										invalidTimes.delete(timeKey(entry.index, 'endTime'));
									}
								}}
								onblur={(event) => normalizeTime(entry.index, 'endTime', event.currentTarget.value)}
								aria-label={`Fim do intervalo de ${row.label} (${position + 1})`}
								aria-invalid={invalidTimes.has(timeKey(entry.index, 'endTime'))
									? 'true'
									: undefined}
								aria-describedby={invalidTimes.has(timeKey(entry.index, 'endTime'))
									? `${uid}-time-hint`
									: undefined}
							/>
							<button
								type="button"
								class="chip-remove"
								{disabled}
								onclick={() => removeInterval(entry.index)}
								aria-label={`Remover intervalo de ${row.label} (${position + 1})`}
							>
								×
							</button>
						</span>
					{/each}

					{#if row.entries.length > 0}
						<button
							type="button"
							class="add-chip"
							{disabled}
							onclick={() => addInterval(row.weekday)}
							aria-label={`Adicionar intervalo à ${row.label}`}
						>
							<Icon iconName="addCircle" iconSize="sm" />
							Adicionar
						</button>
					{:else}
						<span class="no-service">Sem atendimento</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>

	{#if invalidTimes.size > 0}
		<p id="{uid}-time-hint" class="field-hint error" role="alert">
			Horário inválido — use HH:MM (ex.: 09:00).
		</p>
	{/if}

	<div class="section-divider"></div>

	<section class="holidays" aria-labelledby="{uid}-holidays-title">
		<div class="holidays-header">
			<h4 id="{uid}-holidays-title">Feriados</h4>
			<Button variant="outline-neutral" onclick={addHoliday} {disabled}>
				<Icon iconName="addCircle" iconSize="sm" />
				Adicionar feriado
			</Button>
		</div>

		{#if calendar.holidays.length === 0}
			<p class="empty">Nenhum feriado personalizado cadastrado.</p>
		{:else}
			<div class="holiday-list" aria-labelledby="{uid}-holidays-title">
				{#each calendar.holidays as holiday, index (index)}
					<div class="holiday-row">
						<label class="sr-field">
							<span>Data</span>
							<input
								class="text"
								type="date"
								value={holiday.date}
								{disabled}
								oninput={(event) => updateHoliday(index, 'date', event.currentTarget.value)}
								aria-label={`Data do feriado ${index + 1}`}
							/>
						</label>
						<label class="sr-field">
							<span>Nome</span>
							<input
								class="text"
								type="text"
								required
								maxlength={500}
								value={holiday.name}
								{disabled}
								oninput={(event) => updateHoliday(index, 'name', event.currentTarget.value)}
								aria-label={`Nome do feriado ${index + 1}`}
							/>
						</label>
						<label class="sr-field">
							<span>Abrangência</span>
							<select
								class="text"
								value={holiday.scope}
								{disabled}
								onchange={(event) =>
									changeHolidayScope(index, event.currentTarget.value as SlaHolidayScope)}
								aria-label={`Abrangência do feriado ${index + 1}`}
							>
								{#each SLA_HOLIDAY_SCOPES as scope (scope)}
									<option value={scope}>{SLA_HOLIDAY_SCOPE_LABELS[scope]}</option>
								{/each}
							</select>
						</label>
						<div class="sr-field">
							<span>Valor da abrangência</span>
							{#if holiday.scope === 'national'}
								<input
									class="text"
									type="text"
									value=""
									disabled
									aria-label={`Valor da abrangência do feriado ${index + 1}`}
								/>
							{:else if holiday.scope === 'state'}
								<select
									class="text"
									value={holiday.scopeValue ?? ''}
									required
									{disabled}
									onchange={(event) =>
										updateHoliday(index, 'scopeValue', event.currentTarget.value || null)}
									aria-label={`Valor da abrangência do feriado ${index + 1}`}
								>
									<option value="" disabled>Selecione a UF</option>
									{#each SLA_FEDERATION_UNIT_CODES as uf (uf)}
										<option value={uf}>{uf} — {SLA_FEDERATION_UNIT_LABELS[uf]}</option>
									{/each}
									{#if holiday.scopeValue && !isSlaFederationUnit(holiday.scopeValue)}
										<option value={holiday.scopeValue}>
											{holiday.scopeValue} (valor não reconhecido)
										</option>
									{/if}
								</select>
							{:else if municipalitiesStatus === 'loaded'}
								{@const derivedUf =
									holiday.scopeValue && /^\d{7}$/.test(holiday.scopeValue)
										? (SLA_FEDERATION_UNIT_BY_IBGE_PREFIX[holiday.scopeValue.slice(0, 2)] ?? '')
										: ''}
								{@const selectedUf = municipalUfByHoliday.get(index) ?? derivedUf}
								<div class="municipal-cascade">
									<select
										class="text uf-select"
										value={selectedUf}
										{disabled}
										onchange={(event) => {
											const uf = event.currentTarget.value;
											municipalUfByHoliday.set(index, uf);
											if (
												holiday.scopeValue &&
												holiday.scopeValue.slice(0, 2) !==
													SLA_FEDERATION_UNITS[uf as SlaFederationUnit]
											) {
												updateHoliday(index, 'scopeValue', null);
											}
										}}
										aria-label={`UF do município do feriado ${index + 1}`}
									>
										<option value="" disabled>UF</option>
										{#each SLA_FEDERATION_UNIT_CODES as uf (uf)}
											<option value={uf}>{uf}</option>
										{/each}
									</select>
									<select
										class="text municipality-select"
										value={holiday.scopeValue ?? ''}
										required
										disabled={disabled || (!selectedUf && !holiday.scopeValue)}
										onchange={(event) =>
											updateHoliday(index, 'scopeValue', event.currentTarget.value || null)}
										aria-label={`Valor da abrangência do feriado ${index + 1}`}
									>
										<option value="" disabled>
											{selectedUf ? 'Selecione o município' : 'Selecione a UF'}
										</option>
										{#if holiday.scopeValue && !municipalityCodes.has(holiday.scopeValue)}
											<option value={holiday.scopeValue}>
												{holiday.scopeValue} (valor não reconhecido)
											</option>
										{/if}
										{#each municipalities.filter((m) => m.uf === selectedUf) as municipality (municipality.code)}
											<option value={municipality.code}>
												{municipality.name} — {municipality.uf}
											</option>
										{/each}
									</select>
								</div>
							{:else if municipalitiesStatus === 'error'}
								<input
									class="text"
									type="text"
									inputmode="numeric"
									maxlength={7}
									pattern="\d{7}"
									placeholder="Código IBGE (7 dígitos)"
									value={holiday.scopeValue ?? ''}
									required
									{disabled}
									oninput={(event) =>
										updateHoliday(index, 'scopeValue', event.currentTarget.value || null)}
									aria-label={`Valor da abrangência do feriado ${index + 1}`}
									aria-describedby={`${uid}-ibge-hint`}
								/>
							{:else}
								<input
									class="text"
									type="text"
									value={holiday.scopeValue ?? ''}
									disabled
									placeholder="Carregando municípios…"
									aria-label={`Valor da abrangência do feriado ${index + 1}`}
								/>
							{/if}
						</div>
						<label class="sr-field description">
							<span>Descrição</span>
							<input
								class="text"
								type="text"
								value={holiday.description ?? ''}
								maxlength={500}
								placeholder="Opcional"
								{disabled}
								oninput={(event) => updateHoliday(index, 'description', event.currentTarget.value)}
								aria-label={`Descrição do feriado ${index + 1}`}
							/>
						</label>
						<button
							type="button"
							class="chip-remove"
							{disabled}
							onclick={() => removeHoliday(index)}
							aria-label={`Remover feriado ${index + 1}`}
						>
							×
						</button>
					</div>
				{/each}
			</div>
			{#if municipalitiesStatus === 'error' && calendar.holidays.some((holiday) => holiday.scope === 'municipal')}
				<p id="{uid}-ibge-hint" class="field-hint">
					Não foi possível carregar a tabela do IBGE; informe o código de 7 dígitos.
				</p>
			{/if}
		{/if}
	</section>
</div>

<style>
	.calendar-editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
		min-width: 0;
	}
	.calendar-top {
		display: flex;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		min-width: 0;
	}
	.timezone-field {
		width: min(320px, 100%);
	}
	.field-hint {
		margin: 0;
		font-size: 12px;
		color: var(--gray);
	}
	.field-hint.error {
		color: var(--status-error);
	}
	.weekdays {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.weekday-row {
		display: grid;
		grid-template-columns: minmax(160px, 1fr) minmax(0, 3fr);
		gap: var(--spacing-md);
		align-items: center;
		padding: var(--spacing-sm) 0;
		border-bottom: 1px solid var(--white-gray);
		min-width: 0;
	}
	.weekday-row:last-child {
		border-bottom: none;
	}
	.day-cell {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		min-width: 0;
	}
	.day-name {
		font: var(--label);
		color: var(--text-color-primary);
		white-space: nowrap;
	}
	.switch {
		appearance: none;
		position: relative;
		flex: 0 0 36px;
		width: 36px;
		height: 24px;
		margin: 0;
		border: 1px solid var(--white-gray);
		border-radius: 999px;
		background: var(--white-gray);
		cursor: pointer;
		transition: var(--transition-default);
	}
	.switch::after {
		content: '';
		position: absolute;
		top: 2px;
		left: 2px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--white);
		box-shadow: var(--regular-shadow);
		transition: var(--transition-default);
	}
	.switch:checked {
		border-color: var(--secondary-color);
		background: var(--secondary-color);
	}
	.switch:checked::after {
		transform: translateX(12px);
	}
	.switch:focus-visible,
	.add-chip:focus-visible,
	.chip-remove:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.switch:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
	.intervals {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--spacing-xs);
		min-width: 0;
	}
	.interval-chip {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 8px;
		border-radius: 999px;
		background: var(--tint);
	}
	.interval-chip .time {
		width: 52px;
		padding: 2px;
		border: none;
		background: transparent;
		font: var(--paragrafo);
		font-size: 13px;
		text-align: center;
		color: var(--text-color-primary);
	}
	.interval-chip .time:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 1px;
	}
	.dash {
		font-size: 12px;
		color: var(--gray);
	}
	.chip-remove {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		padding: 0;
		border: none;
		border-radius: 50%;
		background: transparent;
		color: var(--gray);
		font-size: 15px;
		line-height: 1;
		cursor: pointer;
	}
	.chip-remove:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.add-chip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		padding: 6px 10px;
		border: 1px dashed var(--white-gray);
		border-radius: var(--radius-sm);
		background: transparent;
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-secondary);
		cursor: pointer;
		white-space: nowrap;
	}
	.add-chip:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	.no-service {
		font-size: 13px;
		color: var(--gray);
	}
	.section-divider {
		border-top: 1px solid var(--white-gray);
	}
	.holidays {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
	}
	.holidays-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.holidays h4 {
		margin: 0;
		font: var(--label);
		color: var(--text-color-primary);
	}
	.empty {
		margin: 0;
		font-size: 13px;
		color: var(--gray);
	}
	.holiday-list {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
		min-width: 0;
	}
	.holiday-row {
		display: grid;
		grid-template-columns:
			minmax(120px, 1fr) minmax(130px, 1.1fr) minmax(110px, 1fr) minmax(240px, 1.7fr)
			minmax(130px, 1fr) 24px;
		gap: var(--spacing-sm);
		align-items: end;
		min-width: 0;
	}
	.sr-field {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		font-size: 12px;
		color: var(--gray);
	}
	.municipal-cascade {
		display: flex;
		flex-direction: row;
		gap: var(--spacing-xs);
	}
	.uf-select {
		flex: 0 0 88px;
		width: 88px;
	}
	.municipality-select {
		flex: 1 1 auto;
		min-width: 0;
	}
	.text {
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		padding: 8px 10px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-primary);
		background: var(--white);
	}
	.text:focus-visible {
		outline: 2px solid var(--secondary-color);
		outline-offset: 2px;
	}
	.text:disabled {
		background: var(--white-gray);
		color: var(--gray);
		cursor: not-allowed;
	}
	@media (max-width: 900px) {
		.weekday-row {
			grid-template-columns: minmax(150px, 1fr) minmax(0, 2fr);
		}
		.holiday-row {
			grid-template-columns: repeat(2, minmax(0, 1fr)) 24px;
		}
		.holiday-row .description {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 520px) {
		.weekday-row {
			grid-template-columns: 1fr;
		}
		.holiday-row {
			grid-template-columns: minmax(0, 1fr) 24px;
		}
	}
</style>
