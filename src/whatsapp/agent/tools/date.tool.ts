import {tool} from "@langchain/core/tools";
import { z } from "zod";


export const getCurrentDate = tool(
    async () => {
        const now = new Date();
        return now.toLocaleString("fr-FR", {
            dateStyle: "full",
            timeStyle: "short",
            timeZone: "Europe/Paris",
        });
    },
    {
        name: "get_current_date",
        description:
            "Renvoie la date et l'heure actuelles. À utiliser dès que " +
            "l'utilisateur demande le jour, la date, l'heure ou des questions " +
            "liées au moment présent.",
        schema: z.object({}),
    },
);