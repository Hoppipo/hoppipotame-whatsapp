import cron from 'node-cron';
import type {ScheduledTask} from 'node-cron';
import {getNextWeekNumber} from "./week.ts";
import {sendWeekPoll} from "./sendWeekPoll.ts";
import {sendWeekendMessage} from "./sendWeekendMessage.ts";
import {getSocket} from "../whatsapp.ts";
import {describeError} from "../errors.ts";

interface SchedulePollOptions {
    groupId: string;
    cronExpr: string;
    timezone: string;
}

/** Tâche planifiée unique : on ne la crée qu'une fois, même après des reconnexions. */
let task: ScheduledTask | undefined;

export function schedulePoll({groupId, cronExpr, timezone}: SchedulePollOptions): void {
    if (!groupId) {
        throw new Error('GROUP_ID manquant dans .env');
    }

    if (task) return; // déjà planifié : on n'empile pas un deuxième cron

    console.log(`Cron actif : "${cronExpr}" (${timezone}) → Groupe ${groupId}`);

    task = cron.schedule(
        cronExpr,
        async () => {
            const nextWeekNumber = getNextWeekNumber();
            try {
                // Le socket est récupéré au moment de l'envoi : c'est toujours
                // celui qui est ouvert, même si le bot s'est reconnecté depuis.
                const sock = getSocket();
                await sendWeekendMessage(sock, groupId);
                await sendWeekPoll(sock, groupId, nextWeekNumber);
            } catch (err) {
                console.error('Échec envoi du sondage planifié :', describeError(err));
            }
        },
        {timezone},
    );
}
