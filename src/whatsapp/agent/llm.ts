import {ChatOllama} from '@langchain/ollama';
import type {BaseCheckpointSaver} from '@langchain/langgraph';
import {MemorySaver} from '@langchain/langgraph';
import {createReactAgent} from '@langchain/langgraph/prebuilt';
import {HumanMessage} from '@langchain/core/messages';
import type {StructuredToolInterface} from '@langchain/core/tools';
import {getCurrentDate} from "./tools/date.tool.ts";
import {describeError} from "../errors.ts";

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:3b';
const SYSTEM_PROMPT =
    process.env.BOT_SYSTEM_PROMPT ||
    'Tu es Hoppipotame, un assistant WhatsApp serviable et concis. Réponds en français, en quelques phrases maximum.';

const TEMPERATURE = Number(process.env.OLLAMA_TEMPERATURE ?? 0.7);
const MAX_TOKENS = Number(process.env.OLLAMA_MAX_TOKENS ?? 300);

async function loadTools(): Promise<StructuredToolInterface[]> {
    return [
        getCurrentDate
    ];
}

async function buildCheckpointer(): Promise<BaseCheckpointSaver> {
    return new MemorySaver();
}

let agentPromise: ReturnType<typeof buildAgent> | undefined;

/** Construit (une seule fois) l'agent ReAct LangGraph adossé à Ollama. */
async function buildAgent() {
    const llm = new ChatOllama({
        baseUrl: OLLAMA_URL,
        model: OLLAMA_MODEL,
        temperature: TEMPERATURE,
        numPredict: MAX_TOKENS,
    });

    const [tools, checkpointer] = await Promise.all([loadTools(), buildCheckpointer()]);

    return createReactAgent({
        llm,
        tools,
        prompt: SYSTEM_PROMPT,
    });
}

interface AskLLMOptions {
    /** Isole la mémoire par conversation (typiquement le JID WhatsApp). */
    threadId?: string;
}

/**
 * Interroge l'agent LangGraph. La mémoire de conversation est isolée par
 * `threadId` (typiquement le JID du groupe ou du contact WhatsApp).
 */
export async function askLLM(
    userText: string,
    {threadId = 'default'}: AskLLMOptions = {},
): Promise<string> {
    agentPromise ??= buildAgent();
    const agent = await agentPromise;

    const result = await agent.invoke(
        {messages: [new HumanMessage(userText)]},
        {configurable: {thread_id: threadId}},
    );

    const raw = result.messages.at(-1)?.content;
    const content =
        typeof raw === 'string'
            ? raw.trim()
            : (raw ?? [])
                .map((part) => ('text' in part && typeof part.text === 'string' ? part.text : ''))
                .join('')
                .trim();

    if (!content) {
        throw new Error('Réponse de l\'agent vide ou inattendue.');
    }
    return content;
}

const FALLBACK_WEEKEND_MESSAGE =
    'Bravo pour cette semaine bien remplie ! 🎉 Profitez-en à fond ce week-end 🌞';

/**
 * Génère un message court félicitant la fin de semaine et invitant à profiter
 * du week-end. Appel direct à Ollama (pas l'agent ReAct) : pas d'outils
 * nécessaires, et on évite de polluer la mémoire de conversation du groupe.
 * Retombe sur un message figé si Ollama échoue ou renvoie une réponse vide.
 */
export async function generateWeekendMessage(): Promise<string> {
    try {
        const llm = new ChatOllama({
            baseUrl: OLLAMA_URL,
            model: OLLAMA_MODEL,
            temperature: 0.8,
            numPredict: 240,
        });

        const result = await llm.invoke([
            new HumanMessage(
                'Écris un message court (1 à 2 phrases), chaleureux et motivant en ' +
                'français, pour féliciter l\'équipe dont tu fais partie pour avoir terminé sa semaine de ' +
                'travail et l\'inviter à profiter de son week-end. Pas de guillemets, ' +
                'pas de signature.',
            ),
        ]);

        const content = typeof result.content === 'string' ? result.content.trim() : '';
        return content || FALLBACK_WEEKEND_MESSAGE;
    } catch (err) {
        console.error(`Échec génération message de fin de semaine (Ollama : ${OLLAMA_URL}) :`, describeError(err));
        return FALLBACK_WEEKEND_MESSAGE;
    }
}
