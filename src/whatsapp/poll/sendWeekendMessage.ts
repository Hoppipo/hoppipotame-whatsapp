import type {WASocket} from "@whiskeysockets/baileys";
import {generateWeekendMessage} from "../agent/llm.ts";

export async function sendWeekendMessage(sock: WASocket, groupId: string): Promise<void> {
    const text = await generateWeekendMessage();
    await sock.sendMessage(groupId, {text});
}
