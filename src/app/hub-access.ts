import "server-only";
import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import { demoWrite, refuseDemoWrite } from "@/lib/demo/guard";
import { medevioConfigFromEnv } from "@/lib/medevio/client";
import { runConfig } from "@/lib/run-config";
import type { HubAccess } from "./hub-display";

// What this visitor may open, for the hub's cards and the menu on every page behind the clinic link.
// Reads the cookie and settings only, never Medevio, so it answers when Medevio does not.

export async function hubAccess(): Promise<HubAccess> {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) {
    return { kind: "locked" };
  }
  return { kind: "open", clinic: await clinicState(), demo: demoAvailable() };
}

async function clinicState() {
  try {
    const config = await runConfig();
    return {
      stopped: config.stopped,
      eligibleTypes: config.eligibleTypeIds.length,
    };
  } catch {
    return null;
  }
}

function demoAvailable(): boolean {
  try {
    return refuseDemoWrite(demoWrite(medevioConfigFromEnv())) === null;
  } catch {
    return false;
  }
}
