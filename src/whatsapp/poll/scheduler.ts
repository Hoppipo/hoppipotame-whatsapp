import cron from 'node-cron';
import type {WASocket} from '@whiskeysockets/baileys';
import {getNextWeekNumber} from "./week.ts";
import {sendWeekPoll} from "./sendWeekPoll.ts";
import {sendWeekendMessage} from "./sendWeekendMessage.ts";

interface SchedulePollOptions {
    groupId: string;
    cronExpr: string;
    timezone: string;
}

export function schedulePoll(
    sock: WASocket,
    {groupId, cronExpr, timezone}: SchedulePollOptions,
): void {
    if (!groupId) {
        throw new Error('GROUP_ID manquant dans .env');
    }

    console.log(`Cron actif : "${cronExpr}" (${timezone}) → Groupe ${groupId}`);

    cron.schedule(
        cronExpr,
        async () => {
            const nextWeekNumber = getNextWeekNumber();
            try {
                await sendWeekendMessage(sock, groupId);
                await sendWeekPoll(sock, groupId, nextWeekNumber);
            } catch (err) {
                console.error('Échec envoi du sondage planifié :', err instanceof Error ? err.message : err);
            }
        },
        {timezone},
    );
}
