import { useNavigate } from "react-router";
import { HARNESS_CATEGORIES_CHANGED } from "../categories/categories-copy";
import { useHarnessCategoriesChanged } from "../categories/use-categories";
import { HarnessMenuButton } from "./harness-menu-button";
import { SETTINGS } from "./screens";
import { useHarnessSummary } from "./use-harness-summary";

// Opens the menu that holds Settings.

export function HarnessButton() {
  const navigate = useNavigate();
  const summary = useHarnessSummary();
  const signal = useHarnessCategoriesChanged()
    ? HARNESS_CATEGORIES_CHANGED
    : null;

  return (
    <HarnessMenuButton
      {...summary}
      signal={signal}
      onSettings={() => navigate(SETTINGS.to)}
    />
  );
}
