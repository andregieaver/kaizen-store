import type { Metadata } from "next";

import { AiManagerPage } from "@/components/admin/ai-manager-page";
import { requirePlatformAdmin } from "@/server/auth";
import { adminLangOf } from "@/lib/admin-lang";
import { assistantAbilities, getConversation, listConversations } from "@/server/owner-assistant";

import {
  decidePlatformApprovalAction,
  deletePlatformConversationAction,
  loadPlatformConversationAction,
  pagePlatformHereAction,
  platformHearAction,
  ratePlatformAnswerAction,
  undoPlatformChangeAction,
  deletePlatformSkillAction,
  savePlatformSkillAction,
} from "./actions";

export const metadata: Metadata = { title: "AI manager" };

/** Kaizen's AI manager (D103): for platform admins. */
export default async function PlatformAssistantPage({ searchParams }: PageProps<"/admin/platform/assistant">) {
  const account = await requirePlatformAdmin();
  const principal = { account, store: null };
  const { c, tab } = await searchParams;
  const [abilities, conversations, conversation] = await Promise.all([
    assistantAbilities(null),
    listConversations(principal),
    typeof c === "string" ? getConversation(principal, c) : null,
  ]);
  return (
    <AiManagerPage
      area="platform"
      lang={adminLangOf(account.adminLocale)}
      base="/admin/platform/assistant"
      siteName="Kaizena Flow"
      settingsHref="/admin/platform/ai"
      accountId={account.id}
      tab={typeof tab === "string" ? tab : undefined}
      abilities={abilities}
      conversations={conversations}
      conversation={conversation}
      skillActions={{ save: savePlatformSkillAction, remove: deletePlatformSkillAction }}
      actions={{
        decide: decidePlatformApprovalAction,
        remove: deletePlatformConversationAction,
        load: loadPlatformConversationAction,
        rate: ratePlatformAnswerAction,
        undo: undoPlatformChangeAction,
        hear: abilities.hear ? platformHearAction : null,
        saveSkill: savePlatformSkillAction,
        pageHere: pagePlatformHereAction,
      }}
    />
  );
}
