import { cache, Suspense } from "react";

import { AdminColorSwitch } from "@/components/admin/admin-colors";
import { SignOutForm } from "@/components/admin/admin-trail";
import { AccountMenu, AdminSwitcher, MenuLink, MenuRow } from "@/components/admin/admin-menus";
import { AdminViewRow } from "@/components/admin/admin-view";
import { MenuNotices } from "@/components/admin/ai-notices";
import { ButtonLink } from "@/components/admin/ui/button";
import { AdminLink } from "@/components/admin/ui/link";
import { Avatar } from "@/components/avatar";
import { platformRoleOf } from "@/lib/platform-access";
import { listStores, listWorkspaces, type Account } from "@/server/auth";
import { avatarFor } from "@/server/avatars";
import { kaizenLifeAppUrl } from "@/server/kaizen-life-accounts";
import { onlyStoreOf } from "@/server/only-store";
import { countPendingRequests } from "@/server/platform";

import { AdminLanguageSwitch } from "@/components/admin/admin-text";
import { adminLangOf } from "@/lib/admin-lang";
import { ASSISTANT_WORDS } from "@/lib/admin-words/assistant";
import { COMMON_WORDS } from "@/lib/admin-words/common";
import { SHELL_WORDS } from "@/lib/admin-words/shell";

import { adminLangAction, colorModeAction } from "@/app/admin/(gated)/(owner)/account/shell-actions";
import { signOut } from "@/app/admin/(gated)/shell-actions";

/** The stores an account works in, once per request (the switcher and the pages both ask). */
export const storesOf = cache((account: Account) => listStores(account));

/** The workspaces an account works in (D748 E7), once per request: never among its stores. */
export const workspacesOf = cache((account: Account) => listWorkspaces(account));

/** Whether the person owns an account's stores or its workspace: the account's billing, extensions and Add to your account are theirs. */
export const ownsAccount = async (account: Account): Promise<boolean> => {
  const [stores, workspaces] = await Promise.all([storesOf(account), workspacesOf(account)]);
  return [...stores, ...workspaces].some((place) => place.role === "owner");
};

/**
 * The one store of a person with nowhere else to go (D938), once per request: the switcher, the phone's menu and the owner's Home ask.
 * Null for everyone with a second place.
 */
export const onlyPlaceOf = cache(async (account: Account) => {
  const [stores, workspaces] = await Promise.all([storesOf(account), workspacesOf(account)]);
  return onlyStoreOf(account, stores, workspaces);
});

/** Requests waiting for Kaizen's team, once per request. */
const waitingFor = cache(() => countPendingRequests());

/** The store's name where there is nothing to switch to (D938): the same words in the same place as the switcher's, without its menu. */
export function PlaceName({ name }: { name: string }) {
  return <span className="truncate px-2 font-medium">{name}</span>;
}

/**
 * The level switcher (D107) with what the person may reach, read on the server. A person with one store and nowhere else to go (D938)
 * has nothing to switch between: in the store its name stands alone, and from the owner's pages (Stores, Account) it is the way back.
 */
export async function LevelSwitcher({ account, level, label, currentSlug }: { account: Account; level: "platform" | "control" | "store" | "hosting"; label: string; currentSlug?: string }) {
  // Everyone on the platform's team reaches the platform (D510).
  const team = platformRoleOf(account) !== null;
  const [stores, workspaces, waiting, only] = await Promise.all([storesOf(account), workspacesOf(account), team ? waitingFor() : 0, onlyPlaceOf(account)]);
  if (only && level === "store") {
    if (only.role !== "owner" || only.slug !== currentSlug) return <PlaceName name={label} />;
    // No menu to hold Rename this store (the owner, 18 December 2026): a pencil beside the name opens Company with the name ready.
    const rename = SHELL_WORDS[adminLangOf(account.adminLocale)].switcher.renameStore;
    return (
      <span className="flex min-w-0 items-center">
        <PlaceName name={label} />
        <ButtonLink
          kind="quiet"
          href={`/admin/${only.slug}/settings/company?rename=1#store-name`}
          title={rename}
          className="px-3"
          icon={
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        >
          <span className="sr-only">{rename}</span>
        </ButtonLink>
      </span>
    );
  }
  if (only && level === "control") {
    return (
      // A way back, drawn as the setup wizard's (`AdminFrame`'s `focus`): a chevron and where it leads.
      <AdminLink href={`/admin/${only.slug}`} className="flex min-h-10 min-w-0 items-center gap-1 px-2 font-medium text-ink-2 hover:text-ink">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="truncate">{only.name}</span>
      </AdminLink>
    );
  }
  return (
    <AdminSwitcher
      level={level}
      label={label}
      stores={stores}
      workspaces={workspaces}
      currentSlug={currentSlug}
      owner={stores.some((store) => store.role === "owner")}
      accountOwner={[...stores, ...workspaces].some((place) => place.role === "owner")}
      platform={team ? { waiting } : null}
    />
  );
}

/** The phone menu's way to the control center, for an owner who has one: not the owner of one store with nowhere else to go (D938). */
export async function ControlCenterLink({ account, label }: { account: Account; label: string }) {
  const [stores, only] = await Promise.all([storesOf(account), onlyPlaceOf(account)]);
  if (only || !stores.some((store) => store.role === "owner")) return null;
  return (
    <AdminLink href="/admin" className="underline">
      {label}
    </AdminLink>
  );
}

/** The way back to Kaizen Life (docs/life-work-summary.md 3.6), read in its own Suspense so the account menu does not wait for it. */
async function LifeLink({ accountId, label }: { accountId: string; label: string }) {
  const life = await kaizenLifeAppUrl(accountId);
  return life ? <MenuLink href={life}>{label} ↗</MenuLink> : null;
}

/**
 * The account menu (D107): who is signed in, their account, the colours, the language, how much the admin shows (D938) and signing out;
 * and the way back to Kaizen Life for an account linked to it (docs/life-work-summary.md 3.6).
 */
export async function AdminAccountMenu({ account, role }: { account: Account; role?: string }) {
  // In the account's language (D312 A0).
  const w = COMMON_WORDS[adminLangOf(account.adminLocale)].accountMenu;
  const avatar = avatarFor(account);
  const owner = await ownsAccount(account);
  return (
    <AccountMenu avatar={<Avatar avatar={avatar} size={32} />} initials={avatar.initials} name={account.name} email={account.email}>
      <MenuLink href="/admin/account">
        {w.yourAccount}
        {role ? <span className="ml-auto text-xs text-muted">{role}</span> : null}
      </MenuLink>
      {/* The account's owner adds an online store or an extension in one press (D748 E7). */}
      {owner ? <MenuLink href="/admin/account/add">{w.addToAccount}</MenuLink> : null}
      <MenuNotices label={ASSISTANT_WORDS[adminLangOf(account.adminLocale)].notices.menu} href="/admin/account/notices" />
      <MenuLink href="/admin/account/kaizen-support">{w.contactSupport}</MenuLink>
      <Suspense fallback={null}>
        <LifeLink accountId={account.id} label={w.kaizenLife} />
      </Suspense>
      <MenuRow label={w.colours}>
        <AdminColorSwitch save={colorModeAction} labels={{ toDark: w.toDark, toLight: w.toLight }} />
      </MenuRow>
      <MenuRow label={w.language}>
        <AdminLanguageSwitch save={adminLangAction} />
      </MenuRow>
      {/* Basic or Advanced (D454), from every page of every level and on a phone: the one switch outside Your account (D938). */}
      <AdminViewRow />
      <div className="mt-1 border-t border-line px-3 pt-2 pb-1 text-sm">
        <SignOutForm action={signOut} label={w.signOut} />
      </div>
    </AccountMenu>
  );
}
