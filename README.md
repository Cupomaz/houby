# Maturitní projekt: Webová aplikace pro predikci výskytu hub

## 1. Úvod a motivace

Česká republika je známá svou silnou houbařskou tradicí. Úspěch při sběru hub však často závisí na náhodě nebo hlubokých znalostech místního prostředí. Tento projekt si klade za cíl digitalizovat a zefektivnit tento proces za pomoci moderních webových technologií. Výsledkem bude webová aplikace přístupná z jakéhokoliv zařízení (PC, tablet, mobilní telefon), která na základě analýzy enviromentálních dat (počasí a stáří lesa) dokáže uživateli lokalizovat místa s nejvyšší pravděpodobností výskytu hub.

## 2. Cíl projektu

Hlavním cílem projektu je vývoj webové aplikace, která:

* **Vypočítá pravděpodobnost** celkového růstu hub v dané lokalitě.
* **Zohlední stáří lesního porostu** jako klíčového faktoru pro rozvoj podhoubí a akumulaci vlhkosti.
* **Zobrazí přehlednou interaktivní mapu** s pravděpodobností výskytu hub a možností vyhledávání vhodných oblastí.

## 3. Datové zdroje a integrace

Aplikace funguje jako integrační platforma pro tři hlavní pilíře dat:

### A. Český hydrometeorologický ústav (ČHMÚ)

* **Využití:** Získávání dat o srážkách za poslední dny, teplotě vzduchu a vlhkosti půdy.
* **Význam:** Vlhkost a teplota jsou klíčovými spouštěči růstu podhoubí.

### B. Lesnická mapa (ÚHÚL / otevřená data)

* **Využití:** Analýza stáří lesních porostů (např. mladiny vs. staré, zralé lesy).
* **Význam:** Stáří lesa má zásadní vliv na mikroklima, hromadění humusu a stabilizaci podhoubí – starší porosty zpravidla poskytují stabilnější podmínky pro růst hub než mladé výsadby.

### C. OpenStreetMap (OSM)

* **Využití:** Mapový podklad pro webové uživatelské rozhraní, zobrazení lesních cest, hranic lesů a topografie terénu.
* **Význam:** Zajištění orientace uživatele v terénu a vizualizace výsledných dat na webu.

## 4. Architektura a Algoritmus

Aplikace obsahuje predikční algoritmus běžící na backendu, který kombinuje získaná data:

```
[Data ČHMÚ: Srážky + Teplota] 
             +                       => [Predikční Algoritmus] => [Heatmapa na OpenStreetMap]
[Lesnická mapa: Stáří lesa]

```

1. **Sběr dat:** Backend webové aplikace si vyžádá data z API ČHMÚ a geografická data o stáří lesů.
2. **Vyhodnocení:** Algoritmus porovná aktuální meteorologické podmínky se stářím lesního porostu a vypočítá index vhodnosti pro růst hub.
3. **Vizualizace:** Výstup je vykreslen jako barevná vrstva (heatmapa) přímo ve webovém prohlížeči na podkladu OpenStreetMap.

## 5. Klíčové funkce aplikace

* **Interaktivní mapa výskytu:** Webová mapa s barevným označením šancí na úspěch (např. červená = sucho/nevhodné porosty, zelená = ideální meteorologické podmínky a vzrostlý les).
* **Filtr stáří lesa:** Možnost filtrovat zobrazené oblasti podle věkových tříd lesního porostu (např. porosty nad 40 let).
* **Uživatelská místa a export (Moje místa):** Možnost uložení oblíbených souřadnic do profilu/lokálního úložiště prohlížeče (LocalStorage) nebo export vybraných tras/bodů ve formátu GPX/KML.
* **Responzivní design:** Optimalizované webové rozhraní dostupné jak na stolním počítači při plánování výletu, tak na displeji smartphonu přímo v terénu.

## 6. Přínos projektu

Projekt prokazuje schopnost pracovat s otevřenými datovými sadami (Open Data), propojovat heterogenní API (meteorologie + geografie) a prezentovat komplexní data v uživatelsky přívětivé webové formě. Má reálné využití a kombinuje vývoj webových aplikací s praktickou biologií a geografií.

## 7. Spuštění aplikace

### Požadavky
Python 3.10+ a nainstalované systémové knihovny GDAL a PROJ (vyžaduje `rasterio`).

### Instalace

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### Sestavení dat (jednorázově, nebo při aktualizaci mapy hub)

Skript `build.py` stáhne dlaždice lesního stáří z WMTS služby Lesů ČR, přečte mapu pravděpodobnosti hub a provede průnik, který vygeneruje GeoJSON soubory pro každou věkovou třídu lesa. Zdroj mapy pravděpodobnosti určuje proměnná `PROBABILITY_SOURCE`: výchozí `chmi` stahuje mapu z API ČHMÚ, hodnota `local` používá soubor `probability.png`.

```bash
python build.py
```

Výsledky se ukládají do adresáře `data/` (GeoJSON, `meta.json` a PNG snímek aktivní mapy pravděpodobnosti `probability.png`). Dlaždice WMTS se cacheují do `data/cache/`, takže opakované sestavení je rychlejší.

### Spuštění webové aplikace

```bash
python app.py
```

Aplikace poběží na `http://127.0.0.1:5000/`.

### Spuštění přes Docker (GHCR)

Sestavený obraz je automaticky publikován do [GitHub Container Registry](https://ghcr.io). Image si můžete stáhnout a spustit příkazem:

```bash
docker pull ghcr.io/cupomaz/houby:latest
docker run -p 5000:5000 -v houby_data:/app/data -v houby_instance:/app/instance ghcr.io/cupomaz/houby:latest
```

Dva trvalé svazky (volumes):

* `houby_data:/app/data` – vygenerované GeoJSON soubory a mezipaměť dlaždic.
* `houby_instance:/app/instance` – databáze aplikace (SQLite) a později uživatelské uploady.

#### Požadované proměnné prostředí

| Proměnná | Význam | Příklad |
|----------|--------|---------|
| `SECRET_KEY` | **Povinný.** Tajný klíč pro šifrování session a CSRF. Bez něj aplikace neodstartuje. | `docker run -e SECRET_KEY="..."` |
| `DATABASE_URL` | Adresa databáze (volitelné). Výchozí: SQLite soubor `instance/houby.sqlite`. | `postgresql://user:pass@db/houby` |
| `PROBABILITY_SOURCE` | Zdroj mapy pravděpodobnosti: `chmi` (výchozí, API ČHMÚ) nebo `local` (soubor `probability.png`). Jiná hodnota zastaví start aplikace. | `chmi` |
| `SESSION_COOKIE_SECURE` | `true` zapne Secure flag na session cookie (pouze přes HTTPS). Výchozí: `true`. Pro lokální HTTP vývoj lze nastavit `false`. | `true` |
| `TRUSTED_PROXY_HOPS` | Počet důvěryhodných reverzních proxy před aplikací. Výchozí: `0` (hlavičky `X-Forwarded-*` se ignorují). | `1` |
| `RATELIMIT_STORAGE_URI` | Úložiště Flask-Limiteru. Výchozí `memory://`; pro více workerů použijte sdílené úložiště. | `redis://localhost:6379` |
| `ADMIN_EMAILS` | Čárkou oddělený seznam e-mailů administrátorů oprávněných spustit `/api/rebuild`. | `admin@example.com` |

Generujte `SECRET_KEY` například takto:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

### Správa databáze (Flask-Migrate)

Pro správu schématu databáze se používá Flask-Migrate. Po Phase 1 obsahuje schéma tabulku `user` (účty).

```bash
export FLASK_APP=app.py
export SECRET_KEY="..."
flask db upgrade
```

### Účty a přihlášení (Phase 1)

Aplikace nabízí registraci, přihlášení a odhlášení přes JSON API. Všechny chybové hlášky jsou v češtině.

| Endpoint | Metoda | Popis | Limitace |
|----------|--------|-------|----------|
| `GET /api/me` | GET | Vrátí aktuálního uživatele (nebo `null`) plus CSRF token | – |
| `POST /api/auth/register` | POST | Registrace nového účtu (`email`, `password`) | 3/min na IP + 10/15 min na IP |
| `POST /api/auth/login` | POST | Přihlášení (`email`, `password`) | 10 neúspěšných/15 min na IP + 5 neúspěšných/15 min na IP+email |
| `POST /api/auth/logout` | POST | Odhlášení | – |

Pravidla:
* E-mail se před uložením ořezá a převede na malá písmena.
* Heslo musí mít alespoň 10 znaků.
* Pro neexistující e-mail i špatné heslo vrací přihlášení stejnou chybu (`Neplatný e-mail nebo heslo.`), aby neumožňoval enumeraci uživatelů.
* CSRF token se bere z `GET /api/me` a posílá v hlavičce `X-CSRFToken` u všech mutujících požadavků.
* Neautorizované volání API vrací JSON 401 v češtině.

### Uložená místa (Phase 2)

Přihlášený uživatel může ukládat, zobrazovat, upravovat a mazat svá oblíbená místa na mapě. Každé místo patří svému vlastníkovi – cizí uživatel k němu nemá přístup.

| Endpoint | Metoda | Popis | Limitace |
|----------|--------|-------|----------|
| `GET /api/places` | GET | Vrátí seznam míst přihlášeného uživatele | – |
| `POST /api/places` | POST | Vytvoření nového místa (`name`, `lat`, `lon`, volitelně `species`, `private_note`) | 10/min na IP |
| `PATCH /api/places/<id>` | PATCH | Úprava místa (`name`, `private_note`, `species`) | 10/min na IP |
| `DELETE /api/places/<id>` | DELETE | Smazání místa | 10/min na IP |

Pravidla:
* Souřadnice devono být v rámci ČR: délka 12.04–19.12, šířka 48.40–51.06.
* `species` musí být název houby ze `static/mushrooms.json` (nebo prázdný).
* `name` max 100 znaků, `private_note` max 1000 znaků.
* Limit 50 míst na uživatele.
* Každé endpoint vyžaduje přihlášení a vynucuje vlastnictví – cizí uživatel dostane 404 (nezjišťuje se, zda místo existuje).
* Neautorizované volání vrací JSON 401 v češtině.

### Deník sběru (Phase 3)

Přihlášený uživatel může ke každému svému místu vést soukromý deník sběru (záznam o sklizni). Deník patří k místu a je viditelný pouze jeho vlastníkovi. Smazáním místa se smažou i všechny jeho záznamy o sklizni (kaskádové smazání na úrovni databáze).

| Endpoint | Metoda | Popis | Limitace |
|----------|--------|-------|----------|
| `GET /api/places/<id>/harvest` | GET | Vrátí seznam záznamů o sklizni pro místo (nejdřív nejnovější) | 10/min na IP |
| `POST /api/places/<id>/harvest` | POST | Vytvoření záznamu (`date`, `rating` 1–5, volitelná `note` max 500) | 10/min na IP |
| `PATCH /api/places/<id>/harvest/<entry_id>` | PATCH | Úprava záznamu (`date`, `rating`, `note`) | 10/min na IP |
| `DELETE /api/places/<id>/harvest/<entry_id>` | DELETE | Smazání záznamu | 10/min na IP |

Pravidla:
* Každé endpoint vyžaduje přihlášení a vynucuje vlastnictví přes vlastníka místa – cizí uživatel dostane 404.
* `date` je povinné ve formátu RRRR-MM-DD a nemůže být v budoucnosti.
* `rating` musí být v rozmezí 1 až 5.
* `note` je volitelná, maximálně 500 znaků.
* Limit 100 záznamů o sklizni na jedno místo.
* Všechny chybové hlášky jsou v češtině.

Ovládání v prohlížeči:
* V detailu místa (po kliknutí na uložené místo v seznamu) se zobrazí sekce „Sklizené huby“.
* Tlačítkem „Přidat záznam o sklizni“ otevřete formulář pro nový záznam (datum, hodnocení 1–5, volitelná poznámka).
* U každého záznamu lze tlačítky „Upravit“ a „Smazat“ záznam změnit nebo odstranit.
* Poznámky a záznamy o sklizni nikdy nejsou sdíleny (připraveno pro pozdější fázi sdílení).

Ovládání v prohlížeči (moje místa):
* Po přihlášení se v panelu objeví tlačítko "Moje místa".
* Kliknutím na mapu se otevře popup pro uložení nového místa (vyplňte název).
* Uložená místa se zobrazí jako markery na mapě a v seznamu pod "Moje místa".
* V detailu místa lze upravit název, poznámku a druh huby, nebo místo smazat.

Aplikace poběží na `http://127.0.0.1:5000/`.

Ovládání v prohlížeči (mapa hub)

* Tlačítko „Pravděpodobnost“ na mapě zobrazí nebo skryje vrstvu pravděpodobnosti; zdroj (API ČHMÚ nebo lokální PNG) určuje `PROBABILITY_SOURCE`.
* Po zapnutí vrstvy pravděpodobnosti se v panelu zobrazí samostatný posuvník „Průhlednost pravděpodobnosti“ (výchozí 60 %).
* V nabídce vlevo vyberte věkovou třídu lesa (např. "61-80 let"). Zobrazí se pouze plochy, kde současně platí nejvyšší nebo druhý nejvyšší výskyt hub.
* Posuvník "Průhlednost vrstvy" mění neprůhlednost zobrazené vrstvy.
* Kliknutím na plochu zobrazíte informační okno s věkovou třídou a třídou pravděpodobnosti hub.
* Barvy: tmavě zelená = nejvyšší pravděpodobnost (třída 4), světle zelená = druhá nejvyšší (třída 3).

### Opětovné sestavení při aktualizaci dat

Mapa pravděpodobnosti hub se aktualizuje denně. Pro opnieuw sestavení dat spusťte:

```bash
python build.py
```

nebo přes HTTP endpoint (běží-li aplikace). Endpoint vyžaduje přihlášeného
administrátora uvedeného v `ADMIN_EMAILS`, platný CSRF token a je rate-limitovaný:

```bash
curl -X POST http://127.0.0.1:5000/api/rebuild -b cookies.txt -H "X-CSRFToken: ..."
```

Stav sestavení lze zjistit na `http://127.0.0.1:5000/api/status`.
