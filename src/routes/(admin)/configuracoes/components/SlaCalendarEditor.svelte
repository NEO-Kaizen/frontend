<script lang="ts">
	import Button from '$lib/components/Button.svelte';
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

	type IntervalField = 'weekday' | 'startTime' | 'endTime';
	type HolidayField = 'date' | 'scope' | 'scopeValue' | 'description';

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

	function updateInterval(index: number, field: IntervalField, value: number | string): void {
		const intervals = snapshot().intervals.map((interval, position) =>
			position === index ? { ...interval, [field]: value } : interval
		);
		updateIntervals(intervals as SlaCalendarInterval[]);
	}

	function addInterval(): void {
		updateIntervals([
			...snapshot().intervals,
			{ weekday: 1, startTime: '09:00', endTime: '18:00' }
		]);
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
	<div class="field">
		<label class="label" for="{uid}-timezone">Fuso horário</label>
		<input
			id="{uid}-timezone"
			class="text"
			type="text"
			value={calendar.timezone}
			{disabled}
			oninput={(event) => onchange({ ...snapshot(), timezone: event.currentTarget.value })}
		/>
	</div>

	<div class="block">
		<div class="block-header">
			<p class="label">Intervalos de atendimento</p>
			<Button variant="outline-neutral" onclick={addInterval} {disabled}>
				Adicionar intervalo
			</Button>
		</div>

		{#if calendar.intervals.length === 0}
			<p class="hint">Nenhum intervalo cadastrado.</p>
		{:else}
			<ul class="list">
				{#each calendar.intervals as interval, index (index)}
					<li class="row">
						<label class="sr-field">
							<span>Dia da semana</span>
							<select
								class="text day"
								value={interval.weekday}
								{disabled}
								onchange={(event) =>
									updateInterval(index, 'weekday', Number(event.currentTarget.value))}
								aria-label={`Dia do intervalo ${index + 1}`}
							>
								{#each Object.entries(SLA_WEEKDAY_LABELS) as [weekday, label] (weekday)}
									<option value={Number(weekday)}>{label}</option>
								{/each}
							</select>
						</label>
						<label class="sr-field">
							<span>Início</span>
							<input
								class="text time"
								type="time"
								value={interval.startTime}
								{disabled}
								oninput={(event) => updateInterval(index, 'startTime', event.currentTarget.value)}
								aria-label={`Início do intervalo de ${SLA_WEEKDAY_LABELS[interval.weekday] ?? index + 1}`}
							/>
						</label>
						<label class="sr-field">
							<span>Fim</span>
							<input
								class="text time"
								type="time"
								value={interval.endTime}
								{disabled}
								oninput={(event) => updateInterval(index, 'endTime', event.currentTarget.value)}
								aria-label={`Fim do intervalo de ${SLA_WEEKDAY_LABELS[interval.weekday] ?? index + 1}`}
							/>
						</label>
						<Button
							variant="outline-neutral"
							onclick={() => removeInterval(index)}
							{disabled}
							aria-label={`Remover intervalo ${index + 1}`}
						>
							Remover
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="block">
		<div class="block-header">
			<p class="label">Feriados</p>
			<Button variant="outline-neutral" onclick={addHoliday} {disabled}>Adicionar feriado</Button>
		</div>

		{#if calendar.holidays.length === 0}
			<p class="hint">Nenhum feriado cadastrado.</p>
		{:else}
			<ul class="list">
				{#each calendar.holidays as holiday, index (index)}
					<li class="row holiday-row">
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
						<Button
							variant="outline-neutral"
							onclick={() => removeHoliday(index)}
							{disabled}
							aria-label={`Remover feriado ${index + 1}`}
						>
							Remover
						</Button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.calendar-editor {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-md);
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-xs);
		max-width: 320px;
	}
	.label {
		font: var(--label);
		color: var(--text-color-primary);
		margin: 0;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}
	.block-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: var(--spacing-sm);
	}
	.row {
		display: flex;
		align-items: flex-end;
		gap: var(--spacing-sm);
		flex-wrap: wrap;
	}
	.holiday-row .description {
		flex: 1;
		min-width: 200px;
	}
	.sr-field {
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 12px;
		color: var(--gray);
	}
	.text {
		box-sizing: border-box;
		padding: 8px 10px;
		border: var(--border-default);
		border-radius: var(--radius-sm);
		font: var(--paragrafo);
		color: var(--text-color-primary);
		background: var(--white);
		width: 100%;
	}
	.day {
		max-width: 180px;
	}
	.time {
		max-width: 140px;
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
	.hint {
		margin: 0;
		font-size: 13px;
		color: var(--gray);
	}
</style>
