import { isRequired, isValidText } from '$lib/utils/validations';

// Limites confirmados com o backend para os campos de identificação do
// solicitante (update de solicitação). Fonte única para validação e `maxlength`.
export const REQUESTER_AREA_MAX_LENGTH = 100;

export const REQUESTER_DEPARTMENT_MAX_LENGTH = 100;

export const REQUESTER_MANAGER_MAX_LENGTH = 150;

export const REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH = 100;

export interface RequesterIdentityFields {
	area?: string | null;
	department?: string | null;
	manager?: string | null;
	additionalContact?: string | null;
}

function maxLengthMessage(limit: number): string {
	return `Máximo de ${limit} caracteres.`;
}

// Regras compartilhadas pelas edições do ADM/Analista e do solicitante —
// espelham o `StepIdentification.validate()` do formulário público.
// Precedência por campo: obrigatório -> formato -> limite máximo -> mínimo.
export function validateRequesterIdentityFields(
	requester: RequesterIdentityFields
): Record<string, string> {
	const errors: Record<string, string> = {};
	const area = (requester.area ?? '').trim();
	const department = (requester.department ?? '').trim();
	const manager = (requester.manager ?? '').trim();
	const additionalContact = (requester.additionalContact ?? '').trim();

	if (!isRequired(area) || !isValidText(area)) {
		errors['requester.area'] = 'Campo obrigatório, apenas texto.';
	} else if (area.length > REQUESTER_AREA_MAX_LENGTH) {
		errors['requester.area'] = maxLengthMessage(REQUESTER_AREA_MAX_LENGTH);
	}

	if (department && !isValidText(department)) {
		errors['requester.department'] = 'Apenas texto.';
	} else if (department.length > REQUESTER_DEPARTMENT_MAX_LENGTH) {
		errors['requester.department'] = maxLengthMessage(REQUESTER_DEPARTMENT_MAX_LENGTH);
	}

	if (!isRequired(manager) || !isValidText(manager)) {
		errors['requester.manager'] = 'Campo obrigatório, apenas texto.';
	} else if (manager.length > REQUESTER_MANAGER_MAX_LENGTH) {
		errors['requester.manager'] = maxLengthMessage(REQUESTER_MANAGER_MAX_LENGTH);
	}

	// Contato adicional aceita qualquer formato (telefone, e-mail etc.);
	// só exige o mínimo de 3 caracteres quando preenchido.
	if (additionalContact && additionalContact.length < 3) {
		errors['requester.additionalContact'] = 'Informe um contato válido.';
	} else if (additionalContact.length > REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH) {
		errors['requester.additionalContact'] = maxLengthMessage(
			REQUESTER_ADDITIONAL_CONTACT_MAX_LENGTH
		);
	}

	return errors;
}
