<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import Button from '$lib/components/Button.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { formatSlaTime } from '$lib/utils/sla-format';
	import {
		SLA_HOLIDAY_SCOPES,
		SLA_HOLIDAY_SCOPE_LABELS,
		SLA_WEEKDAY_LABELS,
		type SlaCalendar,
		type SlaCalendarInterval,
		type SlaHoliday,
		type SlaHolidayScope
	} from '$lib/types/sla-policy';

	interface Props {
		calendar: SlaCalendar;
		disabled?: boolean;
		onchange: (calendar: SlaCalendar) => void;
	}

	let { calendar, disabled = false, onchange }: Props = $props();

	const uid = $props.id();

	type HolidayField = 'date' | 'scope' | 'scopeValue' | 'description';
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

	function normalizeTime(index: number, field: 'startTime' | 'endTime', value: string): void {
		const trimmed = value.trim();
		updateInterval(index, field, trimmed === '' ? '' : formatSlaTime(trimmed));
	}

	function addInterval(weekday: number): void {
		updateIntervals([...snapshot().intervals, { weekday, startTime: '09:00', endTime: '18:00' }]);
	}

	function toggleDay(weekday: number): void {
		if (activeDays.has(weekday)) {
			updateIntervals(snapshot().intervals.filter((interval) => interval.weekday !== weekday));
			return;
		}
		addInterval(weekday);
	}

	function removeInterval(index: number): void {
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
		const holidays = snapshot().holidays.map((holiday, position) =>
			position === index ? { ...holiday, scope } : holiday
		);
		updateHolidays(holidays);
	}

	function addHoliday(): void {
		updateHolidays([
			...snapshot().holidays,
			{ date: '', scope: 'national', scopeValue: null, description: '' }
		]);
	}

	function removeHoliday(index: number): void {
		updateHolidays(snapshot().holidays.filter((_, position) => position !== index));
	}
</script>

<div class="calendar-editor">
	<div class="calendar-top">
		<div class="field timezone-field">
			<label class="label" for="{uid}-timezone">Fuso horário</label>
			<div class="timezone-input">
				<span class="material-symbols-outlined md" aria-hidden="true">language</span>
				<input
					id="{uid}-timezone"
					type="text"
					value={calendar.timezone}
					{disabled}
					oninput={(event) => onchange({ ...snapshot(), timezone: event.currentTarget.value })}
				/>
			</div>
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
					{#each row.entries as entry (entry.index)}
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
								oninput={(event) =>
									updateInterval(entry.index, 'startTime', event.currentTarget.value)}
								onblur={(event) =>
									normalizeTime(entry.index, 'startTime', event.currentTarget.value)}
								aria-label={`Início do intervalo ${entry.index + 1}`}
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
								oninput={(event) =>
									updateInterval(entry.index, 'endTime', event.currentTarget.value)}
								onblur={(event) => normalizeTime(entry.index, 'endTime', event.currentTarget.value)}
								aria-label={`Fim do intervalo ${entry.index + 1}`}
							/>
							<button
								type="button"
								class="chip-remove"
								{disabled}
								onclick={() => removeInterval(entry.index)}
								aria-label={`Remover intervalo ${entry.index + 1}`}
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
						<label class="sr-field">
							<span>Valor da abrangência</span>
							<input
								class="text"
								type="text"
								value={holiday.scope === 'national' ? '' : (holiday.scopeValue ?? '')}
								disabled={disabled || holiday.scope === 'national'}
								required={holiday.scope !== 'national'}
								oninput={(event) =>
									updateHoliday(index, 'scopeValue', event.currentTarget.value || null)}
								aria-label={`Valor da abrangência do feriado ${index + 1}`}
							/>
						</label>
						<label class="sr-field description">
							<span>Descrição</span>
							<input
								class="text"
								type="text"
								value={holiday.description}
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
	.label {
		font-size: 12px;
		color: var(--gray);
	}
	.timezone-input {
		display: flex;
		align-items: center;
		gap: var(--spacing-sm);
		padding: 0 var(--spacing-sm);
		border: var(--border-default);
		border-radius: var(--radius-sm);
		background: var(--white);
		color: var(--gray);
	}
	.timezone-input input {
		width: 100%;
		min-width: 0;
		padding: 8px 0;
		border: none;
		outline: none;
		font: var(--paragrafo);
		font-size: 13px;
		color: var(--text-color-primary);
		background: transparent;
	}
	.timezone-input:focus-within {
		border-color: var(--secondary-color);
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
		height: 20px;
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
		width: 14px;
		height: 14px;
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
		transform: translateX(16px);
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
		width: 18px;
		height: 18px;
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
			minmax(120px, 1fr) minmax(110px, 1fr) minmax(110px, 1fr) minmax(140px, 2fr)
			20px;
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
			grid-template-columns: repeat(2, minmax(0, 1fr)) 20px;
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
			grid-template-columns: minmax(0, 1fr) 20px;
		}
	}
</style>
