import { useLocation, useNavigate } from "react-router";
import { cn } from "../ui/cn";
import { NavItem } from "../ui/nav-item";
import { ScrollRegion } from "../ui/scroll-region";
import { HarnessButton } from "./harness-button";
import { LogoLink } from "./logo-link";
import { SCREEN_GROUPS } from "./screens";
import { useSidebarCounters } from "./use-sidebar-counters";

// Two groups: what you deploy from, and *Author*, the harness you write (#516).

export function Sidebar({ className }: { className?: string }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const counters = useSidebarCounters();

  return (
    <ScrollRegion
      as="aside"
      aria-label="Navigation"
      className={cn(
        "flex w-sidebar shrink-0 flex-col gap-panel px-cell pt-inline pb-panel",
        className,
      )}
    >
      {/* Level with the panel's two 48px bands, below its 1px border. */}
      <div className="flex flex-col pt-px">
        <div className="flex h-12 items-center">
          <LogoLink className="px-inline" />
        </div>
        <div className="flex h-12 items-center">
          <HarnessButton />
        </div>
      </div>
      {SCREEN_GROUPS.map((group) => (
        <div key={group.label} className="flex flex-col gap-tight">
          {group.headed ? (
            <div className="px-inline text-gray-11 text-meta">
              {group.label}
            </div>
          ) : null}
          <nav aria-label={group.label} className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <NavItem
                key={item.to}
                icon={item.icon}
                label={item.label}
                counter={counters[item.to] ?? null}
                active={pathname === item.to}
                onClick={() => navigate(item.to)}
              />
            ))}
          </nav>
        </div>
      ))}
    </ScrollRegion>
  );
}
