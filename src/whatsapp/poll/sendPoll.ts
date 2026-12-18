import type {WAMessage, WASocket} from "@whiskeysockets/baileys";
import type {PinDuration} from "../../api/pollRequest.ts";

export interface SendPollOptions {
    name: string;
    values: string[];
    selectableCount: number;
    /** Durée d'épinglage en secondes ; absent = pas d'épinglage. */
    pinDuration?: PinDuration;
}

/** Envoie un sondage quelconque dans un groupe, et l'épingle si demandé. */
export async function sendPoll(
    sock: WASocket,
    groupId: string,
    {name, values, selectableCount, pinDuration}: SendPollOptions,
): Promise<WAMessage> {
    const msg = await sock.sendMessage(groupId, {poll: {name, values, selectableCount}});
    if (!msg) {
        throw new Error('Échec de l\'envoi du sondage.');
    }
    if (pinDuration) {
        await sock.sendMessage(groupId, {pin: msg.key, type: 1, time: pinDuration});
    }
    return msg;
}
