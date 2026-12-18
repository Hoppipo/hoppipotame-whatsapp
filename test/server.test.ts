import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import type {AddressInfo} from 'node:net';
import type {WASocket} from '@whiskeysockets/baileys';
import {startApiServer} from '../src/api/server.ts';

const sent: unknown[] = [];
let connected = true;
const fakeSock = {
    sendMessage: async (jid: string, content: unknown) => {
        sent.push({jid, content});
        return {key: {id: 'MSG1', remoteJid: jid}};
    },
} as unknown as WASocket;

const server = startApiServer({
    port: 0, token: 'secret', defaultGroupId: '1@g.us',
    getSocket: () => { if (!connected) throw new Error('off'); return fakeSock; },
});
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
after(() => server.close());

const post = (body: unknown, token = 'secret') => fetch(`${base}/polls`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Authorization: `Bearer ${token}`},
    body: typeof body === 'string' ? body : JSON.stringify(body),
});

test('GET /health', async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), {status: 'ok', whatsapp: 'connected'});
});

test('POST /polls refuse un mauvais jeton', async () => {
    assert.equal((await post({name: 'Q', values: ['a', 'b']}, 'nope')).status, 401);
});

test('POST /polls refuse un JSON invalide / une requête invalide', async () => {
    assert.equal((await post('{oops')).status, 400);
    const res = await post({name: 'Q', values: ['a']});
    assert.equal(res.status, 400);
    assert.ok(Array.isArray(((await res.json()) as {errors: unknown}).errors));
});

test('POST /polls envoie et épingle le sondage', async () => {
    sent.length = 0;
    const res = await post({name: 'Resto ?', values: ['Pizza', 'Sushi'], pin: true});
    assert.equal(res.status, 201);
    assert.equal(((await res.json()) as {id: string}).id, 'MSG1');
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[0], {jid: '1@g.us', content: {poll: {name: 'Resto ?', values: ['Pizza', 'Sushi'], selectableCount: 1}}});
    assert.equal((sent[1] as {content: {time: number}}).content.time, 604800);
});

test('POST /polls sans pin n\'épingle pas', async () => {
    sent.length = 0;
    assert.equal((await post({name: 'Q', values: ['a', 'b']})).status, 201);
    assert.equal(sent.length, 1);
});

test('POST /polls renvoie 503 si WhatsApp est déconnecté', async () => {
    connected = false;
    assert.equal((await post({name: 'Q', values: ['a', 'b']})).status, 503);
    connected = true;
});

test('route inconnue et mauvaise méthode', async () => {
    assert.equal((await fetch(`${base}/nope`)).status, 404);
    assert.equal((await fetch(`${base}/polls`)).status, 405);
});
