import type {WAMessage, WASocket} from "@whiskeysockets/baileys";
import {sendPoll} from "./sendPoll.ts";

export async function sendWeekPoll(
    sock: WASocket,
    groupId: string,
    weekNumber: number,
): Promise<WAMessage> {
    return sendPoll(sock, groupId, {
        name: `W${weekNumber}`,
        values: ['1️⃣ Lundi', '2️⃣ Mardi', '3️⃣ Mercredi', '4️⃣ Jeudi', '5️⃣ Vendredi', '🏡 TT', '🌴 OFF', '🏫 À l\'école'],
        selectableCount: 8,
        pinDuration: 604800,
    });
}
