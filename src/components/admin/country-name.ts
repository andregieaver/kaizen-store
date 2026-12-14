"use client";

import { useMemo } from "react";

import { ADMIN_LANG_FACTS } from "@/lib/admin-lang";
import { regionName } from "@/lib/markets";

import { useAdminLang } from "./admin-text";

/** A country's name in the admin's language (D338): the page editor's view note, and the countries a page is for (`page-reader-fields.tsx`). */
export function useCountryName(): (code: string) => string {
  const locale = ADMIN_LANG_FACTS[useAdminLang()].locale;
  return useMemo(() => (code: string) => regionName(code, locale), [locale]);
}
