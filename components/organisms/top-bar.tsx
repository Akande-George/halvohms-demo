"use client";

import { Menu, Search } from "lucide-react";
import { getMyFacilities, setActiveFacility } from "@/lib/data";
import { useData } from "@/lib/hooks/use-data";
import { canViewAllFacilities } from "@/lib/permissions";
import type { Practitioner, Session } from "@/lib/types";
import { FacilityPicker } from "@/components/molecules/facility-picker";
import { SearchTrigger } from "@/components/molecules/search-trigger";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "./account-menu";

/** Bar across the top: menu button (tablets), facility switcher, search, and the account avatar on tablets. */
export function TopBar({ user, session, onMenu, onSearch, onReset }: { user: Practitioner; session: Session; onMenu: () => void; onSearch: () => void; onReset: () => void }) {
  const { data: facilities = [] } = useData(() => getMyFacilities());

  return (
    <header className="sticky top-0 z-20 bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-[4.25rem] max-w-[1400px] items-center gap-3 px-4 md:px-8">
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={onMenu}>
          <Menu className="size-5" />
        </Button>
        <FacilityPicker
          options={facilities.map((f) => ({ id: f.id, name: f.name, code: f.code }))}
          value={session.activeFacility}
          allowAll={canViewAllFacilities(user.role)}
          onChange={setActiveFacility}
        />
        <div className="ml-auto flex flex-1 items-center justify-end gap-3">
          <SearchTrigger onOpen={onSearch} className="hidden max-w-sm md:flex" />
          <Button variant="outline" size="icon" className="bg-card md:hidden" aria-label="Search" onClick={onSearch}>
            <Search aria-hidden className="size-4" />
          </Button>
          <div className="lg:hidden">
            <AccountMenu user={user} compact onReset={onReset} />
          </div>
        </div>
      </div>
    </header>
  );
}
