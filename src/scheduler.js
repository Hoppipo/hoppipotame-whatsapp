import cron from 'node-cron';
import { getNextWeekNumber } from './week.js';
import { sendWeekPoll } from './whatsapp.js';

export function schedulePoll(sock, { groupId, cronExpr, timezone }) {
  if (!groupId) {
    throw new Error('GROUP_ID manquant dans .env');
  }

  console.log(`Cron actif : "${cronExpr}" (${timezone}) → groupe ${groupId}`);

  cron.schedule(
    cronExpr,
    async () => {
      const week = getNextWeekNumber();
      console.log(`[${new Date().toISOString()}] Envoi du sondage W${week}`);
      try {
        await sendWeekPoll(sock, groupId, week);
        console.log(`Sondage W${week} envoyé.`);
      } catch (err) {
        console.error('Échec envoi sondage :', err);
      }
    },
    { timezone },
  );
}
