import 'dotenv/config';
import type {WASocket} from '@whiskeysockets/baileys';
import {connect, listenMentions, listGroups} from './whatsapp/whatsapp.ts';
import {schedulePoll} from './whatsapp/poll/scheduler.ts';
import {getNextWeekNumber} from './whatsapp/poll/week.ts';
import {sendWeekPoll} from "./whatsapp/poll/sendWeekPoll.ts";
import {sendWeekendMessage} from "./whatsapp/poll/sendWeekendMessage.ts";

const args = new Set(process.argv.slice(2));
const MODE_LIST = args.has('--list-groups');
const MODE_SEND_NOW = args.has('--send-now');

const GROUP_ID = process.env.GROUP_ID;
const TZ = process.env.TZ || 'Europe/Paris';
const CRON_EXPR = process.env.CRON_EXPR || '0 17 * * 5';

async function printGroups(sock: WASocket): Promise<void> {
    const groups = await listGroups(sock);
    console.log('\nGroupes auxquels tu participes :\n');
    for (const {id, name} of groups) {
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

        if (MODE_SEND_NOW) {
            const week = getNextWeekNumber();
            console.log(`Envoi immédiat du sondage W${week}...`);
            await sendWeekendMessage(sock, GROUP_ID!);
            await sendWeekPoll(sock, GROUP_ID!, week);
            process.exit(0);
        }

        if (!GROUP_ID || GROUP_ID === '') {
            console.log('GROUP_ID absent du .env. Voici les groupes disponibles :');
            await printGroups(sock);
            process.exit(0);
        }

        schedulePoll(sock, {groupId: GROUP_ID, cronExpr: CRON_EXPR, timezone: TZ});
        listenMentions(sock, {groupId: GROUP_ID});
    },
});
