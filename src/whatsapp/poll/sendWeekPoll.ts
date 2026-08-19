import type {WAMessage, WASocket} from "@whiskeysockets/baileys";

export async function sendWeekPoll(
    sock: WASocket,
    groupId: string,
    weekNumber: number,
): Promise<WAMessage> {
    const msg = await sock.sendMessage(groupId, {
        poll: {
            name: `W${weekNumber}`,
            values: ['1️⃣ Lundi', '2️⃣ Mardi', '3️⃣ Mercredi', '4️⃣ Jeudi', '5️⃣ Vendredi', '🏡 TT', '🌴 OFF', '🏫 À l\'école'],
            selectableCount: 8,
        },
    });

    if (!msg) {
        throw new Error('Échec de l\'envoi du sondage.');
    }
    await sock.sendMessage(groupId, {pin: msg.key, type: 1, time: 604800,});
    return msg;
}