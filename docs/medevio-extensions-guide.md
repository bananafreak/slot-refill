# Medevio Extensions – výtah z průvodce

Výtah vlastními slovy, staženo 2026-12-11. Doslovné znění, kód a JSON příklady jsou jen v originálu:

- https://developers.medevio.cz/guides/medevio-extensions/using-oauth-2.0-to-access-the-medevio-api-from-a-clinic-extension
- https://developers.medevio.cz/guides/medevio-extensions/getting-started
- Nečteno: https://developers.medevio.cz/guides/medevio-extensions/scribes-and-note-taking-clinic-extensions-integration-guide

Dokumentace uvádí produkční domény `.cz` (`api.medevio.cz`, `my.medevio.cz`, `connect-console.medevio.cz`); my běžíme proti `.dev`.

## Co to znamená pro nás

- **API klíč je správná volba.** Signed launch z `CLINIC_MENU` dá jen kliniku a lékaře, trasy vázané na pacienta vrací `403`; `reservation.list_for_patient` a `calendar.read` vyžadují `patientId` = `context.patientId`. Napříč klinikou (všechny zrušené termíny, všichni čekatelé) přes signed launch číst nejde.
- Klinický API klíč podle průvodce umožňuje i práci mimo kliknutí; signed launch zatím ne.
- Bezpečnostní body, které platí i pro API klíč: klíč jen na serveru, nic z tokenů/klíčů nelogovat, prohlížeči posílat jen zobrazovaná pole, v UI ukázat kliniku, kliniku/pacienta nebrat z URL, chyby `401`/`403`/`404` končí jasnou zprávou, ne prázdnou stránkou.
- Volitelný bonus: tlačítko v Medevio (`CLINIC_MENU`, `type: REDIRECT` s `url`, bez signed launch) by otevřelo naše rozšíření přímo z aplikace. Vyžaduje draft v Connect Console a schválení vstupu do Testing.

## Dvě cesty autentizace

| | Signed Launch (OAuth 2.0) | Klinický API klíč |
|---|---|---|
| Jak se otevře | `launchUrl` s jednorázovým `launch` (60 s) | vaše `url` se zástupnými znaky ID |
| Přístup | access token 30 min, obnova až 12 h od kliknutí | klíč, který klinika vydá a vloží ručně |
| Volání běží jako | lékař, který klikl, v jedné klinice | uživatel, kterému byl klíč vydán |
| ID kliniky/žádanky/pacienta | z odpovědi tokenu (`context`) | z URL |
| Práce mimo kliknutí | zatím ne | ano |

Vydání klíče: webová aplikace → Propojky → Správa API klíčů → Přidat API klíč (předvolby oprávnění, např. „Přepis zdravotního záznamu“). Medevio nevidí, zda klinika klíč do rozšíření vložila.

## Connect Console a životní cyklus rozšíření

- Stavy: **Draft** (tlačítka nikdo nevidí) → **Testing** (manifest měníte sami, tlačítka vidí jen správci a lidé z Medevio) → **Approved** (každá změna přes schválení) → volitelně **Published** (nabídka v Obchodě).
- Testovací klinika musí zůstat **nespuštěná**; jen taková může mít rozšíření v Testing.
- Kroky: Add new extension (Name, Slug 3–64 znaků `a-z0-9-`, slug = OAuth `client_id`, nelze změnit) → Images (PNG/JPEG do 300 kB, SVG ne; ikona povinná min. 256×256) → manifest → **Try it out on my clinic** → **Ask for Testing** → **Submit for approval** → **Ask to publish**.
- Po schválení se další verze zkouší na druhém rozšíření v Testing (např. `…-test`), nikdy neodeslaném ke schválení.

## Manifest (JSON, verzovat v repu, neobsahuje tajemství)

Kořen: `manifestVersion: 1`, `defaultLocale` (`cs`…), `slug`, `name` (≤255), `shortDescription` (~75), `description` (Markdown), `iconUrl`, `imageUrl`, `publisher { name, websiteUrl, termsUrl? }`, `infobox { title, text, button? }`, `version`, `owners: ["CLINIC"]`, `countries` (`CZ`/`SK`), `config { launchers, connect, price, requiredExternalPaymentType }`, `localizations`.

Tlačítko (`config.launchers[]`):
- `key` (stabilní, nepřejmenovávat), `scope`: `PATIENT_REQUEST_DETAIL` | `PATIENT_RECORD_DETAIL` | `CLINIC_MENU`.
- `type`: `REDIRECT` (nová záložka) | `HOOK` (Medevio POSTne na váš endpoint, lékaři ukáže `{ message }` do 500 znaků; odpověď 2xx do 10 s, ≤64 kB).
- `launchMode: SIGNED` → otevře `connect.launchUrl`; jinak povinné `url` se zástupnými znaky `{{patientRequestId}}`, `{{patientId}}`, `{{clinicId}}`, `{{clinicSlug}}`. Tlačítko, jehož zástupný znak nejde doplnit, se nezobrazí.
- `label`, `buttonIconUrl` (60×60 PNG), `availabilityRules` (jen na žádance/kartě; na `CLINIC_MENU` tlačítko trvale vypnou).
- `HOOK` s `apiKeyHeader`: Medevio posílá API klíč kliniky, nastavuje ho ručně na instalaci; bez něj `EXTENSION_HOOK_FAILED`.

Validace odmítne: neznámé pole (i překlep), `null` i u volitelného pole (vynechat), obrázky mimo složku Connect Console, `SIGNED` bez `connect`, `HOOK`/`launchUrl` bez `https://`, `price` bez obou měn `CZK` a `EUR`, chybějící `countries`. `CLINIC_WORKSPACE` zatím nepoužívat.

Cena: bez `price` zdarma; Testing se nefakturuje.

## Signed Launch (OAuth 2.0) – pro úplnost

- Klíčový pár EC P-256 (ES256). JWK smí mít jen `kty`, `crv`, `x`, `y`, `kid`, `alg`, volitelně `use`; jiné pole (hlavně `d`) → odmítnutí. Max 3 klíče; rotace přes nový `kid` a nový manifest.
- `config.connect`: `launchUrl` (https), `jwks` (1–3), `permissions` (scopes), `maxSessionSeconds` (1800–43200, výchozí 43200), `includeUserEmail`.
- Launch: Medevio přidá `iss` (ověřit proti pevnému seznamu) a `launch` (jednorázový, 60 s). Hned vyměnit na serveru a přesměrovat na čistou URL.
- Výměna: `POST {iss}/external/v1/connect/token`, form-urlencoded, `grant_type=urn:ietf:params:oauth:grant-type:token-exchange`, `subject_token=<launch>`, `subject_token_type=urn:medevio:params:oauth:token-type:launch`, `client_assertion_type=urn:ietf:params:oauth:client-assertion-type:jwt-bearer`, `client_assertion=<JWT>`, volitelně `client_id`.
- Client assertion: hlavička `alg=ES256`, `kid`; claims `iss`=`sub`=slug, `aud`=přesná URL token endpointu, `jti` nové UUID, `iat`, `exp` ≤ 5 min.
- Odpověď: `access_token`, `token_type: Bearer`, `expires_in: 1800`, `session_expires_in: 43200`, `scope`, `context { clinicSlug, clinicId, patientRequestId, patientId }`, `user { id, name, surname, locale, isNurse }`. `context` je jediný důvěryhodný zdroj; `Cache-Control: no-store`.
- Obnova: stejný endpoint, `subject_token=<poslední access_token>`, `subject_token_type=urn:ietf:params:oauth:token-type:access_token`. Relaci ukončuje jen `invalid_grant`; `CONNECT_RATE_LIMITED`, `CONNECT_UNAVAILABLE`, síťová chyba ji nechávají. Limit 60 požadavků/min na kliniku.

### Scopes a omezení na pacienta z kontextu

Platí jen pro signed launch. Klinický API klíč s právy Read a Write dosáhne na stejné endpointy bez těchto omezení (potvrzeno v zadání).

`patient_request.read`, `patient_request.list_for_patient`, `clinic_medical_record.write`, `attachment.write`, `patient_request.update`, `tag.read`, `patient.read` (jen `context.patientId`), `reservation.list_for_patient` (povinné `filter.patientRequestFilter.patientId` = kontext; `includeSummary` → 403), `calendar.read` (`filter.patientId` = kontext), `patient_request_type.read`, `patient_request.create` (jen kontext; `externalId` musí začínat `<slug>:`), `patient_request_message.read`, `patient_request_message.send`, `clinic.read`, `reservation.create`, `reservation.reschedule`, `reservation.cancel` (vše vázané na `context.patientId`). Volání mimo scope → `403 EXTENSION_PERMISSION_NOT_GRANTED`.

### Chyby API

- `401`: token vypršel / uživatel odebrán → obnovit, při `invalid_grant` nechat lékaře otevřít znovu.
- `403 EXTENSION_PERMISSION_NOT_GRANTED`, `403 USER_PERMISSION_MISSING` (role lékaře akci nepovoluje), `403 FORBIDDEN` (jiná klinika / odinstalováno): neopakovat, říct lékaři.
- Token endpoint: `CONNECT_INVALID_REQUEST`, `CONNECT_UNSUPPORTED_GRANT`, `CONNECT_INVALID_CLIENT`, `invalid_grant` s `CONNECT_LAUNCH_INVALID` / `_EXPIRED` / `_USED`, `CONNECT_INSTALLATION_INACTIVE`, `CONNECT_USER_INACTIVE`, `CONNECT_SESSION_MAX_AGE`; `429 CONNECT_RATE_LIMITED`; `503 CONNECT_UNAVAILABLE`.

## Bezpečnostní kontrolní seznam (11 bodů)

1. Ověřit `iss` proti pevnému seznamu.
2. Výměna a obnova jen na serveru; privátní klíč a tokeny nikdy do prohlížeče.
3. Kliniku, žádanku, pacienta a uživatele brát jen z odpovědi tokenu, ne z URL.
4. Launch použít jednou a hned.
5. Přesměrovat na čistou URL; nelogovat `launch`, assertion ani tokeny.
6. V UI ukázat přihlášeného lékaře a kliniku.
7. Relace na serveru; cookie HTTP-only, `Secure`, `SameSite=Lax`, vlastní timeout nečinnosti a odhlášení.
8. Privátní klíč ve správci tajemství, rotace ročně.
9. Prohlížeči jen pole, která UI zobrazuje.
10. Pracuje-li rozšíření s konkrétní žádankou, odmítnout jiná ID.
11. API klíče držet odděleně od launch tokenů.

## Testování a schválení

- Okrajové stavy: vypršelý launch, dvojí otevření, obnova po vypršení, limit relace, odinstalace, nepřepsat ručně psaný text lékaře, zachovat `visibleToPatient`.
- Před odesláním: tlačítko na správném místě; správná klinika/žádanka/pacient; u API klíče jasná hláška, když klíč chybí, je neplatný (`401`) nebo bez práv (`403`); chyby končí zprávou, ne prázdnou stránkou.

## Reporting usage (placená rozšíření, pro nás nerelevantní)

`POST {iss}/external/v1/connect/usage` s client assertion a `events[]` (1–100; `eventId` idempotentní, `clinicId`, `type`, `credits`, `occurredAt`, `details` bez osobních údajů). Musí zapnout Medevio. Limit 600 událostí/min.
