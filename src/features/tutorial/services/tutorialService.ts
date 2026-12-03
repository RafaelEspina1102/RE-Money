import { db, type DbExecutor, runWrite } from "@/db/client";

import { countRows } from "../../settings/repositories/resetRepository";
import { readAllSettings, writeSetting } from "../../settings/repositories/settingsRepository";
import { TOPIC_IDS, type TopicId } from "../content";

/** "true" once the first-run tutorial was finished or skipped. Seeded as "false". */
const COMPLETE_KEY = "onboarding_complete";
/** Comma-separated IDs of the topics read to the end. */
const TOPICS_KEY = "tutorial_topics_done";

/**
 * The tutorial opens by itself only in an empty app: a new install, or after Reset
 * everything. Phones that had data before the tutorial existed, and restored
 * backups, still say "false" but aren't empty (owner decision 2026-12-03).
 */
export function isTutorialPending(): boolean {
  if (readAllSettings(db)[COMPLETE_KEY] === "true") return false;
  return Object.values(countRows(db)).every((count) => count === 0);
}

export async function completeTutorial(): Promise<void> {
  return runWrite((tx) => writeSetting(tx, COMPLETE_KEY, "true"));
}

function readDone(ex: DbExecutor): TopicId[] {
  const saved = (readAllSettings(ex)[TOPICS_KEY] ?? "").split(",");
  return TOPIC_IDS.filter((id) => saved.includes(id));
}

export const getDoneTopics = (): TopicId[] => readDone(db);

export async function markTopicDone(id: TopicId): Promise<void> {
  return runWrite((tx) => {
    const done = readDone(tx);
    if (!done.includes(id)) writeSetting(tx, TOPICS_KEY, [...done, id].join(","));
  });
}

/** Settings → Restart tutorial: forgets which topics were read. */
export async function restartTutorial(): Promise<void> {
  return runWrite((tx) => writeSetting(tx, TOPICS_KEY, ""));
}
