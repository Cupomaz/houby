# ZÁVĚREČNÁ STUDIJNÍ PRÁCE — dokumentace
# Webová aplikace pro predikci výskytu hub

<!-- Titulní list (nečíslovaná strana)
     - úplný název školy
     - název práce, případně podtitul
     - jméno autora, studijní obor, třída, školní rok -->

## Poděkování

## Prohlášení

## Anotace
### Klíčová slova

## Obsah

## Seznam zkratek a symbolů

## Úvod
<!-- nečísluje se, popis problému, motivace, cíl práce -->

## 1 Teoretická a metodická východiska
### 1.1 Houbařství a predikce výskytu hub
### 1.2 Stáří lesního porostu a vliv na růst hub
### 1.3 Geografická data a souřadnicové systémy
<!-- WGS84 (EPSG:4326), S-JTSK (EPSG:5514), WMTS, rastry, GeoJSON -->
### 1.4 Formulace cíle a výběr metod

## 2 Využité technologie
### 2.1 Python a Flask
### 2.2 Perzistence a zabezpečení backendu
<!-- SQLAlchemy, Flask-Migrate, Flask-Login, Flask-WTF, Flask-Limiter -->
### 2.3 Geoprocessing
<!-- numpy, rasterio, shapely, pyproj, Pillow -->
### 2.4 Frontend a mapové podklady
<!-- Leaflet, OpenStreetMap, HTML/CSS/JS bez buildu -->
### 2.5 Docker a nasazení
### 2.6 Datové zdroje a externí služby
<!-- ČHMÚ API, Lesy ČR WMTS (POROSTLCR), OpenStreetMap -->

## 3 Způsoby řešení a použité postupy
### 3.1 Architektura aplikace
<!-- přehled modulů, adresářová struktura repozitáře -->
### 3.2 Databázový model
<!-- User, Place, HarvestEntry; ER diagram; migrace -->
### 3.3 Zpracování geodat (pipeline)
#### 3.3.1 Klasifikace mapy pravděpodobnosti hub
#### 3.3.2 Stahování a cache WMTS dlaždic lesního stáří
#### 3.3.3 Průnik vrstev a tvorba GeoJSON
#### 3.3.4 Vstupní data a metadata výstupu
### 3.4 Backendové API a autentizace
#### 3.4.1 Účty a relace (registrace, přihlášení, odhlášení)
#### 3.4.2 Uložená místa
#### 3.4.3 Deník sběru
#### 3.4.4 CSRF, vlastnictví zdrojů a rate limiting
#### 3.4.5 Administrace a přestavba dat
### 3.5 Frontend a interaktivní mapa
<!-- menu druhů hub, výběr věkové třídy lesa, vrstva, průhlednost, popup -->
### 3.6 Automatická aktualizace dat
<!-- background build thread, /api/status, 24h freshness -->
### 3.7 Zabezpečení aplikace
<!-- bezpečnostní hlavičky, CSP, scrypt, validace vstupů, error handling -->
### 3.8 Konfigurace, migrace a nasazení
<!-- .env proměnné, docker-entrypoint.sh (flask db upgrade), Docker -->
### 3.9 Testování a CI/CD
<!-- tests/test_security.py, GitHub Actions, GHCR -->

## 4 Výsledky řešení, výstupy, uživatelský manuál
### 4.1 Funkce aplikace
### 4.2 Uživatelský manuál
#### 4.2.1 Prohlížení mapy výskytu hub
#### 4.2.2 Registrace, přihlášení a správa účtu
#### 4.2.3 Moje místa
#### 4.2.4 Deník sběru (sklizené houby)
### 4.3 Správa a aktualizace dat
<!-- python build.py, POST /api/rebuild, GET /api/status, limity -->
### 4.4 Splněné a nesplněné cíle, možný rozvoj

## Závěr
<!-- nečísluje se, zhodnocení cíle, uplatnění v praxi -->

## Seznam použitých informačních zdrojů
<!-- dle ČSN ISO 690, abecedně, [1] … -->

## Seznam příloh
<!-- č. 1 … -->

## Přílohy
### Příloha č. 1 Vývojový diagram pipeline
### Příloha č. 2 ER diagram databáze
### Příloha č. 3 Přehled API endpointů
### Příloha č. 4 Adresářová struktura projektu
### Příloha č. 5 Ukázka výstupních dat (meta.json, GeoJSON)
### Příloha č. 6 Snímky uživatelského rozhraní
### Příloha č. 7 Seznam použitých proměnných prostředí
