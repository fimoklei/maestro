import type { GitHubPage } from "@maestro/core";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import { useHarness } from "../harness/use-harness";
import { inventoryNotRead } from "../inventory/inventory-copy";
import { refreshInventoryReads } from "../inventory/use-connect-inventory";
import { useInventory, useInventoryConfig } from "../inventory/use-inventory";
import { harnessName } from "../shell/target-name";
import { NOT_RELEASED_YET } from "../ui/band-copy";
import { doneSentence } from "../ui/busy-copy";
import { Button } from "../ui/button";
import { rereadLabel } from "../ui/control-labels";
import { NOT_READ_YET } from "../ui/freshness";
import { Icon } from "../ui/icon";
import { IconButton } from "../ui/icon-button";
import { Notice } from "../ui/notice";
import { plainText } from "../ui/phrase";
import { ScreenStatusRegion, useScreenStatus } from "../ui/screen-status";
import { Skeleton } from "../ui/skeleton";
import { SetLocationAction } from "./set-location-action";
import {
  CHANGE_LOCATION,
  CHANGE_LOCATION_SENTENCE,
  CONNECTED_HARNESS,
  GITHUB_NOT_READ,
  GITHUB_REPOSITORY,
  LATEST_RELEASE,
  LOCAL_CLONE,
  LOCATION,
} from "./settings-copy";
import { HARNESS_LOCATION_PAGE } from "./settings-pages";
import { SettingsPanel } from "./settings-panel";
import { SettingsRow } from "./settings-row";
import { SettingsSection } from "./settings-section";

const SCREEN = HARNESS_LOCATION_PAGE.label;
// Re-reads every Inventory view and the Harness, so named for the Inventory.
const INVENTORY = "Inventory";

export function HarnessLocationPage() {
  const queryClient = useQueryClient();
  const config = useInventoryConfig();
  const path = config.data?.inventoryPath ?? null;
  const connected = path !== null;
  const inventory = useInventory({ enabled: connected });
  const harness = useHarness({ enabled: connected });
  const reading =
    config.isFetching || inventory.isFetching || harness.isFetching;
  const [changing, setChanging] = useState(false);

  const reread = () => {
    status.press();
    // The release on the Latest release line is the Harness read's.
    refreshInventoryReads(queryClient, { connectedPath: null, harness: true });
  };

  // Only the Inventory read is stated as a failure: a failed Harness read
  // leaves the release off the Latest release line. The notice names Re-read
  // Inventory rather than carrying it, as the control sits beside the facts.
  const readNotice = inventory.isError ? inventoryNotRead(INVENTORY) : null;
  // A write's done sentence, until the next read.
  const status = useScreenStatus({
    name: SCREEN,
    reading,
    notice: readNotice,
    table: null,
  });
  const releasedVersion = harness.isSuccess
    ? harness.data.releasedVersion
    : undefined;
  const release =
    releasedVersion === undefined
      ? NOT_READ_YET
      : (releasedVersion ?? NOT_RELEASED_YET);
  const github = config.data?.githubRepository ?? null;

  const fact = (
    name: string,
    value: string,
    machine = true,
    github?: GitHubPage,
  ) =>
    status.skeleton ? (
      <SettingsRow name={name} control={<Skeleton className="w-40" />} />
    ) : (
      <SettingsRow
        name={name}
        value={value}
        machine={machine}
        github={github}
      />
    );

  return (
    <SettingsPanel title={SCREEN}>
      <ScreenStatusRegion status={status} />
      {/* Mounted before a failure is, so it is announced (#465). */}
      <Notice trigger={status.readTrigger} notice={readNotice} />
      <SettingsSection
        title={CONNECTED_HARNESS}
        busy={reading}
        action={
          <IconButton
            label={rereadLabel(INVENTORY)}
            busy={reading}
            onClick={reread}
          >
            <Icon of={RefreshCw} />
          </IconButton>
        }
      >
        {fact(LOCAL_CLONE, path ?? NOT_READ_YET, path !== null)}
        {github === null
          ? fact(GITHUB_REPOSITORY, GITHUB_NOT_READ, false)
          : fact(GITHUB_REPOSITORY, github, true, config.data?.github)}
        {fact(LATEST_RELEASE, release, typeof releasedVersion === "string")}
      </SettingsSection>
      <SettingsSection title={LOCATION}>
        <SettingsRow
          name={CHANGE_LOCATION}
          description={CHANGE_LOCATION_SENTENCE}
          control={
            <Button variant="quiet" onClick={() => setChanging(true)}>
              {CHANGE_LOCATION}
            </Button>
          }
        />
      </SettingsSection>
      {changing ? (
        <SetLocationAction
          current={path ?? ""}
          report={status.report}
          onSet={(stored) =>
            status.report(
              plainText(doneSentence("setLocation", harnessName(stored))),
            )
          }
          onClose={() => setChanging(false)}
        />
      ) : null}
    </SettingsPanel>
  );
}
