import {
  makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import pino from 'pino';

const logger = pino({ level: 'warn' });

export async function connect({ onReady, authDir = 'auth' }) {
  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger,
    printQRInTerminal: false,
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
      const code = lastDisconnect?.error?.output?.statusCode;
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

export async function listGroups(sock) {
  const groups = await sock.groupFetchAllParticipating();
  const entries = Object.values(groups).map((g) => ({ id: g.id, name: g.subject }));
  return entries;
}

export async function sendWeekPoll(sock, groupId, weekNumber) {
  const msg = await sock.sendMessage(groupId, {
    poll: {
      name: `W${weekNumber}`,
      values: ['😴 Lundi', '💪 Mardi', '🐪 Mercredi', '🌤️ Jeudi', '🎉 Vendredi', '🏠 TT', '🌴 OFF', '🏫 À l\'école'],
      selectableCount: 8,
    },
  });

  // Épingle le sondage dans le groupe pendant 1 semaine (604800 s).
  await sock.sendMessage(groupId, {
    pin: msg.key,
    type: 1,
    time: 604800,
  });

  return msg;
}
