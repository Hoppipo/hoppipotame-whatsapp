import {createServer} from 'node:http';
import type {IncomingMessage, Server, ServerResponse} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import type {WASocket} from '@whiskeysockets/baileys';
import {validateCreatePoll} from './pollRequest.ts';
import {sendPoll} from '../whatsapp/poll/sendPoll.ts';
import {describeError} from '../whatsapp/errors.ts';

const MAX_BODY_BYTES = 64 * 1024;

export interface ApiServerOptions {
    port: number;
    /** Jeton exigé dans `Authorization: Bearer <token>`. */
    token: string;
    /** Groupe utilisé quand la requête n'en précise pas. */
    defaultGroupId?: string;
    /** Renvoie le socket WhatsApp ouvert (lève une erreur s'il n'y en a pas). */
    getSocket: () => WASocket;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
}

function isAuthorized(req: IncomingMessage, token: string): boolean {
    const header = req.headers.authorization ?? '';
    const expected = Buffer.from(`Bearer ${token}`);
    const given = Buffer.from(header);
    return given.length === expected.length && timingSafeEqual(given, expected);
}

async function readJson(req: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
        size += (chunk as Buffer).length;
        if (size > MAX_BODY_BYTES) throw new HttpError(413, 'Corps de requête trop volumineux.');
        chunks.push(chunk as Buffer);
    }
    try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
        throw new HttpError(400, 'JSON invalide.');
    }
}

class HttpError extends Error {
    status: number;
    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

/**
 * Petite API HTTP du bot.
 *   GET  /health  → état de la connexion WhatsApp (sans authentification)
 *   GET  /groups  → liste des groupes dont le bot fait partie (Bearer token requis)
 *   POST /polls   → crée un sondage dans un groupe (Bearer token requis)
 */
export function startApiServer({port, token, defaultGroupId, getSocket}: ApiServerOptions): Server {
    const server = createServer(async (req, res) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        try {
            if (url.pathname === '/health' && req.method === 'GET') {
                let whatsapp = 'connected';
                try { getSocket(); } catch { whatsapp = 'disconnected'; }
                return sendJson(res, 200, {status: 'ok', whatsapp});
            }

            if (url.pathname === '/groups') {
                if (req.method !== 'GET') {
                    res.setHeader('Allow', 'GET');
                    return sendJson(res, 405, {error: 'Méthode non autorisée.'});
                }
                if (!isAuthorized(req, token)) {
                    return sendJson(res, 401, {error: 'Non autorisé.'});
                }
                let sock: WASocket;
                try {
                    sock = getSocket();
                } catch {
                    return sendJson(res, 503, {error: 'WhatsApp non connecté pour le moment.'});
                }
                const groups = Object.values(await sock.groupFetchAllParticipating())
                    .map((g) => ({id: g.id, name: g.subject, participants: g.participants?.length ?? 0}))
                    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
                return sendJson(res, 200, {groups});
            }

            if (url.pathname === '/polls') {
                if (req.method !== 'POST') {
                    res.setHeader('Allow', 'POST');
                    return sendJson(res, 405, {error: 'Méthode non autorisée.'});
                }
                if (!isAuthorized(req, token)) {
                    return sendJson(res, 401, {error: 'Non autorisé.'});
                }
                const result = validateCreatePoll(await readJson(req), defaultGroupId);
                if (!result.ok) return sendJson(res, 400, {errors: result.errors});

                const {groupId, name, values, selectableCount, pin, pinDuration} = result.value;
                let sock: WASocket;
                try {
                    sock = getSocket();
                } catch {
                    return sendJson(res, 503, {error: 'WhatsApp non connecté pour le moment.'});
                }
                const msg = await sendPoll(sock, groupId, {
                    name, values, selectableCount, pinDuration: pin ? pinDuration : undefined,
                });
                console.log(`[api] Sondage "${name}" envoyé → ${groupId}`);
                return sendJson(res, 201, {id: msg.key.id, groupId, name, values, selectableCount, pinned: pin});
            }

            return sendJson(res, 404, {error: 'Introuvable.'});
        } catch (err) {
            if (err instanceof HttpError) return sendJson(res, err.status, {error: err.message});
            console.error('[api] Erreur :', describeError(err));
            return sendJson(res, 500, {error: 'Erreur interne.'});
        }
    });

    server.listen(port, () => console.log(`API HTTP à l'écoute sur le port ${port}.`));
    return server;
}
