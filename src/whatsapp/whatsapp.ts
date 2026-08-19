import type {proto, WASocket} from '@whiskeysockets/baileys';
import {
  DisconnectReason,
  fetchLatestBaileysVersion,
  jidNormalizedUser,
  makeWASocket,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import {askLLM} from './agent/llm.ts';

const logger = pino({ level: 'warn' });

interface ConnectOptions {
  onReady?: (sock: WASocket) => void | Promise<void>;
  authDir?: string;
}

export async function connect({ onReady, authDir = 'auth' }: ConnectOptions): Promise<WASocket> {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: ['Hoppipotame', 'Chrome', '1.0.0'],
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log('\nScanne ce QR code avec WhatsApp (Paramètres → Appareils connectés) :\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'open') {
      console.log('Connecté à WhatsApp.');
      onReady?.(sock);
    }

    if (connection === 'close') {
      // L'erreur Baileys est une Boom : on lit son statusCode de façon structurelle.
      const code = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)
        ?.output?.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      console.log(`Déconnecté (code=${code}). ${loggedOut ? 'Session expirée, supprime auth/ et relance.' : 'Reconnexion...'}`);
      if (!loggedOut) {
        setTimeout(() => connect({ onReady, authDir }), 3000);
      } else {
        process.exit(1);
      }
    }
  });

  return sock;
}

export async function listGroups(sock: WASocket): Promise<{ id: string; name: string }[]> {
  const groups = await sock.groupFetchAllParticipating();
  const entries = Object.values(groups).map((g) => ({ id: g.id, name: g.subject }));
  return entries;
}

/** Extrait le texte d'un message Baileys, quel que soit son type. */
function extractText(message: proto.IMessage | null | undefined): string {
  if (!message) return '';
  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.imageMessage?.caption ||
    message.videoMessage?.caption ||
    ''
  );
}

/** Récupère la liste des JID mentionnés dans un message. */
function mentionedJids(message: proto.IMessage | null | undefined): string[] {
  return (
    message?.extendedTextMessage?.contextInfo?.mentionedJid ||
    // Repli défensif : certains messages portent contextInfo à la racine.
    (message as { contextInfo?: { mentionedJid?: string[] } } | null | undefined)?.contextInfo
      ?.mentionedJid ||
    []
  );
}

/**
 * Écoute les messages entrants et répond via le LLM quand le bot est tagué.
 * Limité au groupe `groupId` si fourni, sinon répond partout où il est mentionné.
 */
export function listenMentions(sock: WASocket, { groupId }: { groupId?: string } = {}): void {
  // Le bot possède deux identités : son JID téléphone (@s.whatsapp.net) et son
  // LID anonyme (@lid). Les mentions modernes arrivent en LID, on compare donc
  // contre les deux pour ne rater aucun tag.
  const botIds = new Set(
    [sock.user?.id, sock.user?.lid]
      .filter((id): id is string => Boolean(id))
      .map(jidNormalizedUser),
  );

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;

    for (const m of messages) {
      try {
        if (!m.message || m.key.fromMe) continue;

        const remoteJid = m.key.remoteJid;
        if (!remoteJid) continue;

        // Restreint au groupe configuré, si fourni.
        if (groupId && remoteJid !== groupId) continue;

        const mentions = mentionedJids(m.message).map(jidNormalizedUser);
        if (!mentions.some((jid) => botIds.has(jid))) continue;

        const rawText = extractText(m.message);
        // Retire la mention « @numéro » du texte avant de l'envoyer au LLM.
        const prompt = rawText.replace(/@\d+/g, '').trim();
        if (!prompt) continue;

        console.log(`[mention] ${remoteJid} → "${prompt}"`);
        await sock.sendPresenceUpdate('composing', remoteJid);

        let reply: string;
        try {
          console.log(`[LLM] Demande à LLM pour "${prompt}"`);
          reply = await askLLM(prompt, { threadId: remoteJid });
        } catch (err) {
          console.error('Échec appel LLM :', err instanceof Error ? err.message : err);
          reply = '😵 Désolé, je n\'arrive pas à joindre mon cerveau pour le moment.';
        }

        await sock.sendMessage(remoteJid, { text: reply }, { quoted: m });
      } catch (err) {
        console.error('Erreur traitement message :', err);
      }
    }
  });

  console.log(`Écoute des mentions active (bot=${[...botIds].join(', ')}${groupId ? `, groupe=${groupId}` : ', tous groupes'}).`);
}
