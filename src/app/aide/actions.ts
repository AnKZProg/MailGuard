"use server";

import { answerQuestion, type HelpAnswer } from "@/lib/help/answer";
import { diagnose } from "@/lib/help/diagnose";
import { loadHelpFacts } from "@/lib/help/load-facts";
import { optionalQuery } from "@/lib/http/action-input";

/** Answers from written topics and the local database. The question is neither stored nor sent anywhere. */
export async function askHelp(question: string): Promise<HelpAnswer> {
  return answerQuestion(optionalQuery(question) ?? "", diagnose(await loadHelpFacts()));
}
