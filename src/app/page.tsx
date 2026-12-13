import { cookies } from "next/headers";
import {
  ACCESS_COOKIE,
  accessTokenFromEnv,
  cookieGrantsAccess,
} from "@/lib/access";
import {
  createMedevioClient,
  medevioConfigFromEnv,
} from "@/lib/medevio/client";

// The clinic's overview. Only the access cookie from the secret link opens it; without one the
// page says nothing about the clinic. The clinic's name is read live, so it shows which clinic the
// API key runs under.
export default async function Home() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!cookieGrantsAccess(cookie, accessTokenFromEnv())) return <Private />;

  const clinicName = await readClinicName();
  return (
    <main>
      <header className="overview-header">
        <p className="eyebrow">Uvolněné termíny</p>
        {clinicName ? (
          <h1>{clinicName}</h1>
        ) : (
          <h1>Kliniku se teď nepodařilo načíst. Zkuste to za chvíli.</h1>
        )}
      </header>
      <p>Přehled uvolněných termínů a nabídek přijde v dalším kroku.</p>
    </main>
  );
}

async function readClinicName(): Promise<string | null> {
  try {
    const medevio = createMedevioClient(medevioConfigFromEnv());
    return (await medevio.clinic()).name;
  } catch (error) {
    // MedevioError messages carry no key (the client redacts it); log the message, not the object.
    console.error(
      "Overview: clinic not loaded:",
      error instanceof Error ? error.message : "unknown error",
    );
    return null;
  }
}

function Private() {
  return (
    <main>
      <h1>Tato stránka je soukromá.</h1>
      <p>Otevřete ji odkazem, který jste dostali pro svou kliniku.</p>
    </main>
  );
}
