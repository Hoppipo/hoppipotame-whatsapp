import 'dotenv/config';
import { connect, listGroups, sendWeekPoll } from './whatsapp.js';
import { schedulePoll } from './scheduler.js';
import { getNextWeekNumber } from './week.js';

const args = new Set(process.argv.slice(2));
const MODE_LIST = args.has('--list-groups');
const MODE_SEND_NOW = args.has('--send-now');

const GROUP_ID = process.env.GROUP_ID;
const TZ = process.env.TZ || 'Europe/Paris';
const CRON_EXPR = process.env.CRON_EXPR || '0 17 * * 5';

async function printGroups(sock) {
  const groups = await listGroups(sock);
  console.log('\nGroupes auxquels tu participes :\n');
  for (const { id, name } of groups) {
    console.log(`  ${id}\t${name}`);
  }
  console.log('\nCopie l\'ID du groupe voulu dans GROUP_ID (.env).');
}

await connect({
  onReady: async (sock) => {
    if (MODE_LIST) {
      await printGroups(sock);
      process.exit(0);
    }

    if (!GROUP_ID || GROUP_ID === '') {
      console.log('GROUP_ID absent du .env. Voici les groupes disponibles :');
      await printGroups(sock);
      process.exit(0);
    }

    if (MODE_SEND_NOW) {
      const week = getNextWeekNumber();
      console.log(`Envoi immédiat du sondage W${week}...`);
      await sendWeekPoll(sock, GROUP_ID, week);
      console.log('Envoyé.');
      process.exit(0);
    }

    schedulePoll(sock, { groupId: GROUP_ID, cronExpr: CRON_EXPR, timezone: TZ });
  },
});
