/** Corps attendu par `POST /polls`. */
export interface CreatePollRequest {
    /** Groupe cible (xxx@g.us). Par défaut : GROUP_ID du .env. */
    groupId?: string;
    /** Question du sondage. */
    name: string;
    /** Options proposées (2 à 12, uniques). */
    values: string[];
    /** Nombre de choix possibles : 1 = choix unique, values.length = choix multiple illimité. Défaut : 1. */
    selectableCount?: number;
    /** Épingle le sondage dans le groupe. Défaut : false. */
    pin?: boolean;
    /** Durée d'épinglage en secondes : 86400 (24 h), 604800 (7 j) ou 2592000 (30 j). Défaut : 604800. */
    pinDuration?: PinDuration;
}

export const MAX_OPTIONS = 12;
export const PIN_DURATIONS = [86_400, 604_800, 2_592_000] as const;
export type PinDuration = typeof PIN_DURATIONS[number];

export type ValidationResult =
    | { ok: true; value: Required<Omit<CreatePollRequest, 'groupId'>> & { groupId: string } }
    | { ok: false; errors: string[] };

/** Valide et normalise un corps de requête de création de sondage. */
export function validateCreatePoll(body: unknown, defaultGroupId?: string): ValidationResult {
    const errors: string[] = [];
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return {ok: false, errors: ['Le corps doit être un objet JSON.']};
    }
    const b = body as Record<string, unknown>;

    const groupId = b.groupId ?? defaultGroupId;
    if (typeof groupId !== 'string' || !groupId.endsWith('@g.us')) {
        errors.push('"groupId" doit être un ID de groupe (…@g.us), ou GROUP_ID doit être défini.');
    }

    const name = typeof b.name === 'string' ? b.name.trim() : '';
    if (!name) errors.push('"name" (question du sondage) est obligatoire.');

    let values: string[] = [];
    if (!Array.isArray(b.values) || !b.values.every((v) => typeof v === 'string')) {
        errors.push('"values" doit être un tableau de chaînes.');
    } else {
        values = b.values.map((v: string) => v.trim());
        if (values.some((v) => !v)) errors.push('"values" ne doit pas contenir d\'option vide.');
        if (values.length < 2 || values.length > MAX_OPTIONS) {
            errors.push(`"values" doit contenir entre 2 et ${MAX_OPTIONS} options.`);
        }
        if (new Set(values).size !== values.length) errors.push('"values" contient des doublons.');
    }

    const selectableCount = b.selectableCount ?? 1;
    if (
        typeof selectableCount !== 'number' || !Number.isInteger(selectableCount) ||
        selectableCount < 1 || (values.length > 0 && selectableCount > values.length)
    ) {
        errors.push('"selectableCount" doit être un entier entre 1 et le nombre d\'options.');
    }

    const pin = b.pin ?? false;
    if (typeof pin !== 'boolean') errors.push('"pin" doit être un booléen.');

    const pinDuration = b.pinDuration ?? 604_800;
    if (!(PIN_DURATIONS as readonly unknown[]).includes(pinDuration)) {
        errors.push(`"pinDuration" doit valoir ${PIN_DURATIONS.join(', ')}.`);
    }

    if (errors.length) return {ok: false, errors};
    return {
        ok: true,
        value: {
            groupId: groupId as string,
            name,
            values,
            selectableCount: selectableCount as number,
            pin: pin as boolean,
            pinDuration: pinDuration as PinDuration,
        },
    };
}
