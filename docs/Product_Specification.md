# TripMe — Product Specification



> **What this document is:** the product definition for TripMe: what to build, for whom, with which data sources, and how we know it works.

> Engineering conventions (how to build) live in `.claude/skills/build-app-from-spec/SKILL.md` and `.cursor/rules/*.mdc`.



---



## 1. Product Summary



**TripMe** is a travel companion for people exploring a place on foot, by bike or by car. It shows the sights and points of interest (POIs) around the user's live GPS position on a map, and gives each place a short, readable explanation of why it matters, built from trusted sources (Google Places, Wikipedia, Wikidata) and summarised by AI.



Users can:



1. **Explore nearby** — see interesting places around them right now, on a map and in a list, updated as they move.

2. **Learn quickly** — open any place and get a 30-second read: what it is, why it's notable, practical info (hours, rating, photos), and a link to the source.

3. **Save favorites** — keep the places they care about for later.

4. **Plan a route** — choose an origin and destination and see every point of interest along the way, marked on the route with custom markers.

5. **Ask about a place** — ask the AI follow-up questions about any point of interest ("Is it worth the entrance fee?", "Who built it?", "Is there a dress code?"). The AI answers using the place's sources plus a live web search, cites where each answer came from, and the conversation is saved so the user can come back to it later.

6. **Organise in lists** — save places into lists (a default **"Favorites"** list plus any lists they create, e.g. "Athens, May 2026").

7. **Plan a day with AI** — describe the time they have and what they like; get a timed itinerary that respects opening hours and the weather.

8. **Identify what's in front of them** — take a photo of a building and the app tells them which place it is.

9. **Travel smarter** — opening-hours warnings on routes, weather and sunset awareness, a personal journal of visited places, and offline city packs for trips without data.



### 1.1 Platform & UX stance



- **Mobile-first web app (PWA)**, usable in mobile browsers and installable to the home screen.

- Must also be a **first-class desktop experience** in a laptop/PC browser, not a stretched phone layout.

- "Mobile-first" applies to the **whole UX**, not just responsiveness: one-handed use, thumb-reachable controls, map-first screens, bottom sheets, short readable content, glanceable while walking. On desktop the same features use a layout that suits a mouse and a large screen (side panel + map, hover states, keyboard shortcuts).



### 1.2 Tenancy & accounts



- **Single-tenant consumer app.** No organizations, workspaces, teams or member invitations.

- Users **register and log in** themselves (email + password, with the template's existing password reset flow).

- Every user's data (lists, routes, day plans, settings, place conversations, journal and photos, offline packs) is **private to that user**.

- Roles: `USER` (everyone) and `ADMIN` (operator access to the admin/health area). No other roles are needed.



### 1.3 Out of scope (v1)



These are planned for **Phase B** (§12), not built in v1:



- Agency edition: selling TripMe as SaaS to travel agencies and tour operators (§12.7–12.11). This replaces the single-tenant rule in §1.2.



- Sharing lists by private link.

- Turn-by-turn voice navigation (we show the route; navigation is handed off to Google Maps / Apple Maps).

- Native iOS/Android apps, including background GPS tracking while the app is closed (the PWA covers mobile in v1).

- Offline map tiles (offline packs keep places and summaries, but the base map itself needs a connection).

- UI languages other than English.

- Automatic expiry of place conversations.



---



## 2. Users & Key Scenarios



**Primary persona — the curious traveller.** Visiting a city, walking around with a phone, wants to know "what's that building?" and "is there anything worth seeing nearby?" without reading long guides.



**Secondary persona — the road-tripper / planner.** Driving or cycling from A to B, wants to know which sights are along the way and worth a stop. Often plans on a laptop the evening before, then uses the phone on the day.



| # | Scenario |

|---|----------|

| S1 | I open the app in an unfamiliar street and immediately see the interesting places within walking distance. |

| S2 | I tap a marker and read a short explanation of the place, see a photo, and know whether it's open. |

| S3 | I save a church I want to come back to tomorrow, and find it again in my favorites. |

| S4 | On my laptop I plan a drive from Athens to Delphi, see castles, viewpoints and museums along the route, then open the same route on my phone the next day. |

| S5 | While walking, the app follows my position and refreshes nearby places as I move, without me pressing anything. |

| S6 | I filter to only "museums" and "viewpoints" because I'm not interested in shops. |

| S7 | Standing in front of a monastery I ask "Can I visit the inside, and is there a dress code?". The AI searches the web, answers in two sentences with links, and the next morning I reopen the same conversation and ask "What time does it open on Sunday?". |

| S8 | I have 5 hours in Athens, I like Byzantine churches and coffee, and I want to end at my hotel. The app builds a plan with times, skips a museum that is closed on Mondays, puts the viewpoint at sunset, and moves indoor stops to the afternoon when rain is forecast. |

| S9 | I don't know what an old building is. I take a photo and the app opens its place sheet. |

| S10 | Before a trip to Nafplio with no roaming, I download the town as an offline pack. There, without data, I still see what's nearby, read summaries, and tick places as visited; my notes sync when I'm back online. At the end I export a recap of everything I visited. |



---



## 3. Features



### 3.1 Authentication



- Register with email + password; log in; log out; forgot / reset password (reuse the template's existing auth module and `PasswordResetToken` flow).

- After registration the user lands directly on the map (no onboarding wall). A short, skippable 3-step intro explains location permission, favorites and routes.

- Session persists across visits (refresh tokens per the template). Logging out on one device does not affect others.

- **Login is required** to use the map (keeps API cost under control and ties usage to accounts for rate limiting).

- Account settings: change password, preferred language, distance units (km / mi), default travel mode, default POI categories, delete account (hard-deletes the user and all their data after confirmation).



### 3.2 Live location (GPS tracking)



- Uses the browser **Geolocation API** (`watchPosition`, high accuracy) while the app is open in the foreground.

- Shows the user as a pulsing blue dot with an **accuracy circle** and, when available, a **heading cone**.

- **Follow mode** (default on first load): the map recenters on the user as they move. Panning the map manually turns follow mode off; a "recenter" button turns it back on.

- **Permission handling:**

  - Ask for location only after explaining why (pre-permission screen), never on first paint.

  - If denied or unavailable, the app still works: the user can search a place or tap the map to set a "virtual location" and explore around it. A visible banner shows "Location off — exploring around *X*".

- **Movement-aware refresh:** nearby results refresh automatically when the user has moved more than a threshold (default **150 m walking / 1 km driving**) from the last fetch point, or when they pan the map to a new area ("Search this area" button appears after manual pan). No refresh on every GPS tick.

- Location is **not stored server-side as a history**. Only the coordinates of a request are used transiently to compute results (and may be logged in coarse form — rounded to ~1 km — for rate limiting / debugging).



### 3.3 Nearby exploration



- **Map view:** POIs around the current (or virtual) location shown as **custom category markers** (see §5.3). Markers cluster when zoomed out.

- **List view:** the same results as a list sorted by distance, each row showing: photo thumbnail, name, category icon, distance + walking time, rating, open/closed status, favorite toggle.

- **Radius:** user-selectable — 500 m, 1 km (default), 2 km, 5 km, 10 km. The radius is drawn on the map while adjusting.

- **Category filters** (multi-select chips), mapped to Google place types:

  - Landmarks & monuments (`historical_landmark`, `monument`, `tourist_attraction`)

  - Museums & galleries (`museum`, `art_gallery`)

  - Religious sites (`church`, `place_of_worship`, `mosque`, `synagogue`, `hindu_temple`)

  - Parks & nature (`park`, `national_park`, `botanical_garden`, `hiking_area`, `beach`)

  - Viewpoints (`observation_deck`, plus Wikipedia/Wikidata "viewpoint" matches)

  - Historic sites & ruins (`historical_place`, `archaeological_site` via Wikidata)

  - Culture & entertainment (`performing_arts_theater`, `cultural_center`, `amusement_park`, `zoo`, `aquarium`)

  - Food & drink (off by default — opt-in, so the map stays focused on sights)

- **Sort / ranking:** default "Recommended" = blend of notability (has Wikipedia article, number of Google ratings, rating) and distance. Alternatives: "Nearest", "Top rated".

- **Data sources merged** (see §4): Google Places Nearby Search + Wikipedia GeoSearch. Places that exist in both are deduplicated into one POI. Wikipedia-only places (e.g. a historic site Google doesn't flag as an attraction) are shown too, marked with the Wikipedia source badge.

- **Empty state:** "Nothing notable within 1 km — try 5 km" with a one-tap action to widen the radius.



### 3.4 Place details & AI summary



Opening a POI shows a **place sheet** (bottom sheet on mobile, side panel on desktop) with:



1. **Header:** name, category, distance from user, favorite button, "Directions" button.

2. **Photo carousel** (Google Place Photos and/or Wikimedia image), with required attributions.

3. **AI summary — "In short"** (the core feature):

   - **60–120 words**, plain language, in the user's preferred language.

   - Structure: what it is → why it is notable (history / significance) → one practical tip if the sources support it.

   - **Grounded only on retrieved source text** (Wikipedia extract, Wikidata facts, Google editorial summary & attributes). The model must not add facts that aren't in the sources. If the sources are thin, the summary is shorter, and says so; if there are no usable sources, show "No detailed information available" instead of generating anything.

   - Shows **"Sources:"** with links (Wikipedia article, Google Maps listing) and a small "AI-generated summary — may contain mistakes" note.

   - Optional **"Read more"** expands to a longer version (~250 words), generated on demand and cached separately.

   - Optional **"Listen"** button reads the summary aloud using the browser's Speech Synthesis API (no extra API cost) — useful while walking.

4. **Practical info:** address, opening hours (with "Open now / Closes at 18:00"), rating + review count, website, phone, price level, wheelchair-accessible entrance (when Google provides it).

5. **Key facts** (from Wikidata, when available): built / founded year, architect, heritage designation (e.g. UNESCO), height.

6. **Actions:** Save to "Favorites" (heart) · Get directions (deep link to Google Maps / Apple Maps with the user's travel mode) · Add to current route as a stop (if a route is active) · **Save to list…** (§3.6) · **Mark as visited** (§3.12) · **Ask about this place** (opens the place conversation, §3.5).



Summaries are generated **once per place + language + length** and cached server-side (see §6.3), so most opens are instant and cost nothing.



### 3.5 Ask about a place (AI Q&A with web search)



From the place sheet the user can ask free-text questions about that point of interest and get short, sourced answers. The conversation is stored so it can be continued later, on any device.



**Entry points**

- **"Ask about this place"** button in the place sheet actions, plus an "Ask a question…" input at the end of the AI summary block.

- If the user already has a conversation about this place, the place sheet shows **"Continue conversation · N messages"** instead, opening the latest one.

- **Conversations screen** (reachable from Profile, and from a "Recent questions" row on the Saved screen): every conversation the user has, newest first, showing place name, category icon, the last question and its date. Search by place name. Tapping one opens the place sheet with the conversation.



**Asking**

- Composer: multi-line text input (max **500 characters**), send button, and **3–4 suggested questions** generated from the place's category and sources (e.g. "What's the history?", "How long should I spend here?", "Is it accessible?", "Best time to visit?"). Suggestions disappear once the conversation has messages, then reappear as follow-up suggestions under each answer (max 3).

- Answers **stream** in. While the AI searches, show a status line ("Searching the web…" / "Reading 4 sources…"). A **Stop** button cancels generation; the partial answer is kept and marked as stopped.

- Answers are in the user's preferred language, unless the user writes in a different language, in which case the answer follows the question's language.

- Default answer length: **short** (≈ 40–150 words, plain language, glanceable while walking). The user can ask for more detail in a follow-up.

- Each answer can be **read aloud** (same Speech Synthesis "Listen" control as the summary) and **copied**.



**How answers are grounded**

- The model always receives, as context: the place's normalized facts (name, category, address, coordinates, opening hours, Google editorial summary, Wikipedia extract, Wikidata facts — the same snapshots used for the summary, §6.3), the current cached AI summary, and the recent conversation history (last **20 messages**).

- **Web search is enabled** for every question through a search tool the model can call (provider-native web search via the AI SDK, or a search API — config-driven, see §4). The model decides when to search; searches are **biased to the place name + locality** so results stay relevant.

- **Citations are required.** Every answer lists its sources as tappable chips under the text (web page title + domain, Wikipedia, Google Maps, Wikidata). Statements not supported by the place context or a search result must not be made; if the answer can't be found, the AI says so plainly ("I couldn't find reliable information about a dress code") and suggests where to check (official website, phone).

- **Time-sensitive facts** (opening hours, prices, temporary closures, events) prefer Google Places data for hours/status; when web results are used, the answer names the source and its date when available ("According to the museum's website, updated March 2026…").

- **Scope:** answers stay about the place, its surroundings and visiting it (history, architecture, practical tips, nearby context). Off-topic requests get a brief, polite redirect. No medical, legal or safety-critical advice beyond pointing to official sources.

- All answers are labelled **"AI-generated · may contain mistakes"**, like the summary.



**Stored conversations**

- One **conversation** belongs to one user and one place. A user can have several conversations per place ("New conversation" button); the place sheet opens the most recent one by default.

- Each conversation stores its messages (user question, AI answer, citations, status, timestamps) and gets an automatic short title from the first question.

- Conversations are kept **until the user deletes them**: delete one conversation (from its overflow menu or the Conversations screen), or **"Delete all conversations"** in Settings. Account deletion removes all conversations.

- Limits (config-driven): **100 messages per conversation** (then prompt to start a new one); no limit on the number of conversations (list is cursor-paginated).

- **Offline:** previously loaded conversations are readable offline (service-worker cache); the composer is disabled with "You're offline — reconnect to ask".

- Conversations are private: not visible to other users, and **admins see only aggregate usage**, never conversation content.



**Failure & cost behaviour**

- If web search fails or the web-search budget is exhausted, the AI answers from the stored place sources only and shows a small notice ("Web search unavailable — answer based on saved sources").

- If the AI provider is down, the composer shows "Questions are unavailable right now"; existing conversations remain readable.

- Failed answers show **Retry**; retrying replaces the failed answer.



### 3.6 Lists & favorites



Saved places are organised in **lists**.



- **Default list "Favorites":** every user has a list named **"Favorites"**, created automatically in the same transaction as registration. It is always shown first and cannot be deleted or renamed. There is exactly one default list per user.

- **Heart = Favorites.** The heart on a marker popover, list row or place sheet adds/removes the place from "Favorites" with a single tap (optimistic UI, haptic tick).

- **Save to list…:** long-press the heart (mobile) or use "Save to list…" in the place sheet (all devices) to open a sheet with a checkbox per list and an inline **"New list"** field. A place can be in several lists.

- **Manage lists:** create, rename, reorder and delete lists. List name max 60 characters, unique per user; optional emoji icon. Deleting a list asks for confirmation and only removes the list (places stay in other lists; notes and visited state are kept).

- **Saved screen** (the "Saved" tab — see §5): segmented control **Lists · Journal** (§3.12). The Lists view shows each list as a card with name, place count and a 2×2 thumbnail mosaic; "Favorites" is pinned first.

- **List detail:** list + map of its places, search by name, category filter, sort by date added / name / distance from me / **custom order** (drag to reorder). Overflow actions: Rename, **Plan my day from this list** (§3.9), **Download for offline** (§3.13), Delete.

- **Notes and visited state belong to the place, not the list:** each place may have a **personal note** (max 500 chars) and a **visited** state with date (§3.12). Both show in every list containing the place.

- **On the map:** places in "Favorites" show the **heart badge** marker variant; places only in other lists show a **bookmark badge**. Saved places stay visible even when outside the current category filter. A map filter offers "Saved places: all lists / one list / hide".

- **Snapshots:** list items store a snapshot of name, category, coordinates and thumbnail so lists render fast and still work if the upstream source later changes; details are re-fetched when opened.

- **Private only in v1:** lists cannot be shared yet. The model keeps lists self-contained so private share links can be added in Phase B (§12.1).

- Limits (config-driven): 100 lists per user, 1,000 places per list. List and item endpoints are cursor-paginated.



### 3.7 Routes & POIs along the route



- **Create a route:** origin and destination fields with **place autocomplete** (Google Places Autocomplete, proxied by the API). Origin defaults to "My location". Up to **5 intermediate stops** (stops can also be added from a POI's place sheet).

- **Travel mode:** walking, cycling, driving (Google Routes API).

- **Show the route** as a polyline with total distance and duration. If Google returns alternatives, show up to 2 alternative routes the user can switch between.

- **POIs along the route:**

  - **Corridor width** selectable: walking 300 m (default), cycling 1 km, driving 3 km; adjustable 100 m – 10 km.

  - Same category filters as Nearby.

  - Results come from Places Text Search with `searchAlongRouteParameters` on the route polyline, plus Wikipedia GeoSearch at sampled points along the polyline, merged and deduplicated.

  - Each POI is placed on the route with **custom route markers** showing its order along the route (1, 2, 3…), and in a **timeline list** ordered by position along the route: "km 12 · Castle of X · 400 m off route · ~5 min detour".

  - Tapping a POI opens the same place sheet as Nearby.

  - "Add as stop" re-calculates the route through that POI.

- **Saved routes:** the user can name and save a route (origin, destination, stops, travel mode, corridor, filters). Saved routes are listed on a **Routes screen** and re-open with fresh POI data. Plan on desktop, open on phone (S4) works because routes are stored server-side per user.

- **On the move:** when a route is open and location is on, the app shows the user's position on the route and highlights the **next upcoming POI** with its distance ("Next: Old Bridge — 1.2 km ahead"). A subtle in-app notice (toast + optional vibration) appears when the user comes within **200 m** (walk) / **1 km** (drive) of a POI on the route. Foreground only.

- **Navigate:** "Start navigation" deep-links to Google Maps (or Apple Maps on iOS) with origin, destination and stops.



### 3.8 Opening-hours check for routes and plans



Routes and day plans warn when a stop will be closed at the time the user gets there, and suggest a fix.



- **Departure time:** every route has "Leave now" (default) or **"Leave at…"** (date + time, up to 7 days ahead).

- **Visit duration per stop:** defaults by category (museum 90 min, historic site / ruins 60, culture 60, park 45, landmark 20, religious site 20, viewpoint 15, food & drink 60), editable per stop (5 min – 6 h).

- **Schedule:** the API computes arrival and leave times for each stop from the route legs (Google Routes, traffic-aware for driving with the departure time) plus visit durations, in the **place's local time zone**.

- **Check:** each stop is compared with its Google opening hours, including special days (holidays) where Google provides them. Statuses:

  - ✓ **Open during the visit**

  - ⚠ **Closes during the visit** — "Closes 15:00 · you'd have 20 min"

  - ⚠ **Not open yet** — "Opens 10:00 · 25 min wait"

  - ✕ **Closed** at arrival time or all day

  - **Hours unknown** — neutral, never shown as a warning

- **Summary + Fix:** the route summary shows "2 timing issues" with a **Fix** action. The API proposes, in order of preference: a **new stop order** (all permutations are checked — max 5 stops), a **different departure time** ("Leave 30 min earlier"), or **removing** the problematic stop. The user sees before/after (issues, total time) and chooses **Apply** or **Keep mine**.

- **POIs along the route** (not stops) get a small "Closed when you pass" tag in the timeline based on the estimated time the user passes them.

- **On the move:** ETAs are recalculated from live position; if the user is running late and a later stop will close before arrival, a notice offers "Skip" or "Reorder".



### 3.9 AI day planner



"Plan my day": the user describes their time and interests and gets a timed itinerary they can edit, save and follow.



- **Entry points:** "Plan my day" on the Routes screen and in the Explore sheet header; "Plan my day from this list" on any list (§3.6).

- **Form** (one screen, prefilled from preferences):

  - **Start:** my location, or any searched place. **End:** same as start, a chosen place (e.g. hotel), or "anywhere".

  - **Date & start time**, and **duration** (1–12 h) or end time.

  - **Travel mode** (walk / bike / drive).

  - **Interests:** category chips + optional free text (max 300 chars, e.g. "Byzantine churches and good coffee").

  - **Pace:** Relaxed / Normal / Packed (changes the number of stops and visit lengths).

  - **Breaks:** coffee and/or lunch toggles (adds Food & drink stops at sensible times).

  - **Options:** free entry only · wheelchair-accessible only · prefer indoor if it rains (on by default).

- **How a plan is generated:**

  1. The API gathers **candidate places** (max 60): nearby places around start/end within a radius derived from duration and mode, or the places of the chosen list. Each candidate has category, rating, opening hours, coordinates and a short summary.

  2. It fetches the **weather forecast and sun times** for that day (§3.10).

  3. The AI (structured JSON output) **selects and orders stops only from the candidates**, sets visit durations, places breaks, and writes a one-line "why" per stop and a short plan title. Unknown place IDs are rejected server-side.

  4. The API computes the legs (Google Routes) and runs the **opening-hours check** (§3.8). If issues remain, it runs one repair pass with the AI (giving it the issues), then drops any stop that still conflicts. The plan must end within the requested window ±15 min.

  - Progress streams to the client: "Finding places… → Checking hours… → Planning the route…".

- **Result:** a timeline with times ("10:00 · Acropolis Museum · 90 min"), travel legs ("12 min walk"), breaks, a weather icon per hour, total walking distance, and the plan on the map with numbered markers. Each stop shows its "why" and opening-hours status. The plan is labelled AI-generated.

- **Editing:** remove a stop, drag to reorder, **"Suggest another"** for one stop (AI picks an alternative with a similar category and duration), change a visit duration, or **regenerate** the whole plan with the same form. Every edit re-runs the timing check.

- **Saving & using:** "Save plan" stores it as a **saved route of kind Day plan** (with its schedule), listed on the Routes screen and available on all devices. A saved plan can be started like any route (on-the-move next stop, proximity notices, navigation hand-off). "Save stops to a list" adds all stops to a chosen list.

- **Not enough to do:** if too few candidates match, explain why and suggest a wider area or more categories instead of producing a thin plan.



### 3.10 Weather & light awareness



- **Data:** hourly forecast (48 h) from a weather API proxied by the backend (default **Open-Meteo**, config-driven), cached in memory for 30 min per ≈ 10 km grid cell. **Sun times** (sunrise, sunset, golden hour, blue hour) are computed on the device with a small library (e.g. `suncalc`) — no API call.

- **Explore:** a compact **weather chip** on the map (icon, temperature, "Sunset 20:41"). Tapping it shows the next 12 hours and today's light times.

- **Rain and heat:** when rain is likely (precipitation probability ≥ 60 % within the next 3 h) or it is very hot (≥ 35 °C), show a banner ("Rain from 14:00 — indoor places first"), boost indoor categories (museums & galleries, religious sites, culture) in the Recommended sort, and offer an **"Indoor only"** quick filter. Indoor/outdoor is derived from the category and Google place types.

- **Golden hour:** in the hour before sunset, viewpoints show a **"Golden hour in 40 min"** badge; viewpoint place sheets show "Best at sunset · 20:41".

- **Routes & day plans:** forecast at each stop's planned time (icon + temperature), a warning for outdoor stops during expected rain, and the day planner prefers viewpoints near golden hour and indoor stops during rain.

- Temperature follows the units preference (°C / °F). Weather provider attribution is shown next to weather data.



### 3.11 Photo lookup ("What's this?")



- **Entry:** a camera button in the search bar. Opens the camera (`<input type="file" accept="image/*" capture="environment">`) or the photo picker.

- **Client:** resizes the photo to ≤ 1024 px JPEG and **strips EXIF**, then sends it with the current (or virtual) location, compass heading if available, and location accuracy.

- **Server:** builds candidates from places within 300 m (widening to 1 km if fewer than 3), with name, category, short description, distance and bearing from the user; candidates in the direction the user is facing rank higher. A **vision-capable AI model** picks the best match among the candidates only (structured output: place ID or none, confidence 0–1, short reason).

- **Result:**

  - Confidence ≥ 0.75 → opens the place sheet with an "Identified from your photo" tag.

  - 0.4–0.75 → "Is it one of these?" with up to 3 candidate cards.

  - Below 0.4 → "Couldn't identify it" with tips (move closer, fit the whole building in the frame) and a "Search instead" action.

- **Privacy:** the photo is processed in memory and **not stored**. After a match the user can optionally "Add photo to journal" (§3.12), which uploads it as a journal photo.

- Needs a connection; with location off it uses the virtual location or the map centre.



### 3.12 Travel journal & visited map



- **Mark as visited** from any place sheet or list row (saving the place is not required). It records the **visited date** (default now, editable). Un-marking removes it from the journal.

- **"Are you here?" suggestion:** with location on, when the user stays within 50 m of a place from any of their lists for 2+ minutes (app in the foreground), a toast asks "At Agia Ekaterini? Mark as visited". Never automatic; can be turned off in Settings.

- **Journal entry per visited place:** date, personal note (the same note shown in lists, §3.6), and up to **10 photos** (uploaded through the template's existing file upload / `Document` module; resized on the device to ≤ 2048 px, location metadata removed). Photos are private.

- **Journal screen** (Saved tab → Journal):

  - **Visited map:** all visited places with the visited marker variant.

  - **Timeline:** grouped by day and city, with photos and notes.

  - Simple stats: places visited, cities, countries.

- **Trip recap export:** choose a date range or a list → a recap page with a static map image of the visited places (Google Maps Static API through the backend), the places in visit order with dates, notes and the first photo. **"Save as PDF"** uses a print-optimised layout with the browser's print-to-PDF. Visited places can also be exported as **CSV** and **GPX**.



### 3.13 Offline city packs



- **What a pack contains:** places in the chosen area (all sight categories, plus Food & drink if enabled; top places by notability, max **300**), core details (name, category, coordinates, address; Google fields only as far as §4.2 allows), **short AI summaries** in the user's language (missing ones are generated first by background jobs), Wikidata key facts, small thumbnails (≤ 200 px), and the user's own lists, notes, journal entries and conversations for those places.

- **Pack sources:** the visible map area / current city (bounding box up to 20 × 20 km), a list (§3.6), or a saved route's corridor.

- **Flow:** "Download for offline" → preview ("212 places · ≈ 9 MB") → Download → progress (server builds the pack, then the client downloads it in pages) → "Available offline" badge. **Settings → Offline areas** lists packs with size, date and place count, with **Update** and **Delete**, and total storage used. The app requests persistent storage (`navigator.storage.persist()`).

- **Offline behaviour:**

  - Works offline: nearby list (filtered and sorted on the device by distance from GPS, which works without data), place sheets with summaries and facts, lists, notes, visited marks and journal text (synced later), reading stored conversations, saved routes (stored polyline and stops).

  - Not available offline: base map tiles (the map area shows a plain background with markers positioned by coordinates and a "Map needs a connection" note), Q&A, photo lookup, day planner, computing new routes, weather.

- **Freshness:** packs expire after **30 days** (Google coordinate caching limit, §4.2) and offer one-tap update; content older than 7 days is labelled ("Saved 9 days ago").

- **Client implementation — TanStack Query** (already the app's data layer):

  - **Persisted cache:** `PersistQueryClientProvider` with an IndexedDB persister (`@tanstack/query-async-storage-persister` + `idb-keyval`), so cached places, lists, journal and conversations survive reloads and offline launches. Pack-backed queries use a `gcTime` / persister `maxAge` of 30 days; the persister `buster` is the app version.

  - **Same hooks online and offline:** queries use `networkMode: 'offlineFirst'`. Pack data is seeded into the cache with `queryClient.setQueryData` under the **same query keys** the online hooks use (e.g. `['places', id]`, `['lists', id, 'items']`), so screens have no separate offline code path. The nearby query's `queryFn` falls back to filtering pack places on the device when `onlineManager.isOnline()` is false.

  - **Offline writes:** mutations made offline (save to list, notes, visited, journal text) are **paused and queued** by TanStack Query and replayed on reconnect (`queryClient.setMutationDefaults` per mutation key so paused mutations can be rehydrated after a restart, then `resumePausedMutations()` once the cache is restored). UI is optimistic. Journal photo uploads are queued in IndexedDB and uploaded on reconnect.

  - **Service worker** (`vite-plugin-pwa` / Workbox) caches the app shell, fonts, icons and pack thumbnails (cache-first). API JSON is **not** cached by the service worker — TanStack Query owns data caching.

- Limits (config-driven): 10 packs per user, 300 places per pack, 5 pack builds per day.



### 3.14 Search



- Global search bar (top of map on mobile, top of side panel on desktop): searches places by text (Google Places Text Search / Autocomplete), biased to the current map area.

- Selecting a result centers the map on it and opens its place sheet; the user can choose "Explore around here" to make it the virtual location, or "Route to here".



### 3.15 Settings & preferences



- Preferred language for AI summaries and UI (v1 UI in English; summaries in: English, Greek, Spanish, French, German, Italian — the list is config-driven).

- Units: metric / imperial.

- Default travel mode and default radius.

- Default category filters.

- Theme: system / light / dark (map uses a matching light/dark Google map style).

- Proximity alerts on/off (route feature).

- Delete all place conversations (with confirmation).

- "Are you here?" visited suggestions on/off (§3.12).

- Offline areas: list, update and delete downloaded packs; storage used (§3.13).



### 3.16 Admin area (role `ADMIN`)



Minimal operator screens, not a customer-facing feature:



- **Integration health:** status, last success, error rate, and p95 latency for Google Places, Google Routes, Wikipedia, Wikidata and the AI provider.

- **Usage & cost:** daily counts of external calls (by API and SKU), AI tokens used, cache hit rate.

- **Jobs:** list of background jobs from the `BackgroundJob` table (pending / running / failed / done, attempts, last error), with manual retry of failed jobs.

- **AI summaries:** search cached AI summaries by place; regenerate or delete a summary.

- **AI Q&A usage:** daily questions asked, web searches performed, tokens used, failure rate and average answer latency. Aggregate numbers only — admins cannot read user conversations.

- **Feature usage:** day plans generated (success / failed / repaired), photo lookups (match rate by confidence band), weather API calls and cache hit rate, offline packs built (count, average size, failures). Aggregates only — no access to users' lists, journals or photos.



---



## 4. Data Sources & Integrations



All third-party calls go **through the API**; no third-party secret reaches the browser. The single exception is the **Google Maps JavaScript API key** used to render the map, which must be a separate key restricted by HTTP referrer and limited to the Maps JavaScript API only.



| Source | Used for | API |

|--------|----------|-----|

| **Google Maps JavaScript API** | Map rendering, markers (Advanced Markers), clustering, polylines, map styles | Client-side, referrer-restricted key |

| **Google Places API (New)** | Nearby Search, Text Search (incl. search along route), Place Details, Place Photos, Autocomplete | Server-side key, field masks always set |

| **Google Routes API** | Route polyline, distance, duration, alternatives for walk / bike / drive | `computeRoutes`, server-side |

| **Wikipedia (MediaWiki API)** | GeoSearch around a point (`list=geosearch`), article extract & thumbnail (REST `page/summary`) | Public API, with a descriptive `User-Agent`, in the user's language with English fallback |

| **Wikidata** | Structured facts (inception, architect, heritage status, height, official website) and linking Wikipedia ↔ place | `wbgetentities` / SPARQL for small lookups |

| **AI provider** | Short and long summaries; place Q&A answers | Through the template's existing `integrations/ai` module (AI SDK). Provider and model are config-driven (the Q&A model may differ from the summary model). |

| **Web search** | Live information for place Q&A (§3.5) | Exposed to the model as a tool: the AI provider's native web search through the AI SDK where available, otherwise a search API behind an `integrations/web-search` adapter. Server-side key, config-driven provider. |

| **Google Routes API (route matrix)** | Travel times between candidate stops for the day planner and stop re-ordering (§3.8, §3.9) | `computeRouteMatrix`, server-side |

| **Google Places opening hours** | Opening-hours check (§3.8) | Place Details with a field mask limited to `regularOpeningHours`, `currentOpeningHours`, `utcOffsetMinutes` |

| **Google Maps Static API** | Map image in the trip recap (§3.12) | Server-side, proxied |

| **AI provider — vision** | Photo lookup (§3.11) | Vision-capable model through the same `integrations/ai` module; model config-driven |

| **Weather API** | Hourly forecast (§3.10) | Default Open-Meteo, behind an `integrations/weather` adapter; config-driven |

| **Sun times** | Sunrise, sunset, golden hour (§3.10) | Computed on the device (e.g. `suncalc`), no external call |



### 4.1 Matching & deduplication



A Google place and a Wikipedia article are treated as the **same POI** when: names match closely (normalized, fuzzy score ≥ 0.8, language-aware) **and** coordinates are within 150 m (300 m for large sites such as parks or archaeological sites). If Wikidata provides a Google Maps / Knowledge Graph ID or the Wikipedia article provides coordinates matching a single Google result, that wins over fuzzy matching. Matches are stored so they don't need to be recomputed.



### 4.2 Terms, attribution & caching rules



- Show **Google attribution** on the map and next to Google content, and author attributions for Google photos, as required by Google Maps Platform terms.

- Show **Wikipedia attribution** ("From Wikipedia, CC BY-SA") with a link to the article wherever Wikipedia text or derived AI summaries are shown.

- Google content caching follows Google's terms: **`place_id` may be stored indefinitely**; other Google place content (name, coordinates, hours, rating, photos) is cached only for short periods (configurable, default ≤ 24 h for details, ≤ 30 days for coordinates) and refreshed on access. List items keep a minimal snapshot (name, category, coordinates) for display and refresh details when opened.

- Wikipedia / Wikidata content may be cached longer (default 7 days), respecting their API etiquette (rate limits, `User-Agent`, `maxlag`).

- **Offline packs** only contain Google content allowed by these rules (`place_id`, coordinates for ≤ 30 days); other Google fields (hours, ratings, photos) are excluded from packs unless the terms allow it (see §11). Wikipedia/Wikidata-derived content and AI summaries can be included.

- **Weather** data shows the provider's attribution (Open-Meteo: "Weather data by Open-Meteo.com", CC BY 4.0).

- **Web search results** are used transiently to generate an answer. Only the generated answer and its citations (title, URL, domain, retrieved date) are stored with the conversation — never the full content of web pages. Each cited source is shown as a link to the original page.



### 4.3 Cost control



- Always use **field masks** on Places calls and request only the fields the screen needs (list fields for Nearby, full fields only on Place Details).

- Server-side in-memory caching of nearby queries (`@nestjs/cache-manager` default in-memory store), keyed by **rounded coordinates (≈ 500 m grid cell, computed in code) + radius + categories + language** (default TTL 15 min), so users in the same area share results.

- Client-side debouncing: autocomplete requests debounced (≥ 250 ms) and use Places **session tokens**.

- Movement threshold before refresh (§3.2) and "Search this area" instead of auto-fetch on every pan.

- Per-user rate limits (see §7) and a global daily budget per external API; when the budget is hit, degrade gracefully (serve cached data, disable AI generation for new places, show a notice) rather than failing.

- Place Q&A: cap the conversation history sent to the model (last 20 messages), cap output length, and limit web-search calls per answer (default max 3). A separate daily budget for web search; when it's hit, answer from stored sources only (§3.5).

- Day planner: max 60 candidates and one route matrix per generation; at most one AI repair pass. Opening hours reuse cached Place Details (≤ 24 h).

- Weather: cached per ≈ 10 km grid cell for 30 min, shared by all users. Photo lookup: one vision call per photo, small image (≤ 1024 px).

- Offline packs: summaries for a pack are generated as low-priority background jobs and shared with all users; pack builds are rate-limited.



---



## 5. UX & Interface



Follow `DESIGN.MD` for visual language (colors, typography, components) and the shadcn/ui conventions in the app rules.



### 5.1 Mobile layout (< 768 px)



- **Full-screen map** is the home screen.

- **Bottom navigation bar** with 4 tabs: **Explore** (map) · **Routes** (routes + day plans) · **Saved** (lists + journal) · **Profile**.

- **Bottom sheet** with three snap points (peek / half / full) for the nearby list and place details. Drag handle, swipe to dismiss, the map stays visible behind the half state.

- **Floating controls** in the thumb zone (bottom right, above the sheet): recenter / follow-me, layer & filter button. Search bar sits at the top, with a camera button for photo lookup (§3.11); the weather chip sits just below it (§3.10).

- Filters open in a bottom sheet, not a dropdown.

- Tap targets ≥ 44 × 44 px, text ≥ 16 px body, high contrast for outdoor sunlight readability.

- Respect safe areas (`env(safe-area-inset-*)`), `100dvh`, no hover-only interactions.

- Haptic feedback (Vibration API where supported) on save / proximity alert.



### 5.2 Desktop layout (≥ 1024 px)



- **Left side panel** (≈ 400 px) + **map** filling the rest of the screen. Navigation (Explore / Routes / Saved / Profile) as a slim left rail or top bar.

- Place details open in the side panel (stacked over the list with a back button), not a modal.

- Hovering a list row highlights its marker and vice versa.

- Route planner sits in the side panel with origin / destination / stops fields and the POI timeline below.

- Keyboard: `/` focuses search, `Esc` closes the place panel, arrow keys move through list results, `F` toggles favorite on the open place.

- Tablet (768–1023 px) uses the desktop layout with a collapsible side panel.



### 5.3 Map markers



- **Custom SVG markers** per category (icon + category color), built with Google Advanced Markers.

- Variants: default, **selected** (larger, elevated), **favorite** (heart badge — in the "Favorites" list), **saved** (bookmark badge — only in other lists), **on-route** (numbered pin showing order along the route or plan), **visited** (muted).

- Clusters show a count and the dominant category color.

- User location: blue dot + accuracy circle + heading cone.

- Route: primary polyline in brand color; alternatives in grey, tappable to select; corridor shown as a soft translucent band.



### 5.4 States & feedback



- Skeleton loaders for lists and the place sheet; the AI summary shows a short "Writing summary…" shimmer and streams in when generated for the first time.

- Clear empty, error and offline states. Offline: show the last loaded results, lists and offline-pack data with a "You're offline — showing saved data" banner; actions that need a connection are disabled with a short reason.

- Stale data is labelled (e.g. "Hours updated 3 h ago").

- All AI text is labelled as AI-generated.

- **Place conversation UI:** on mobile, the conversation opens as the place sheet at full snap (back arrow returns to the place details); the composer is pinned to the bottom and stays above the on-screen keyboard. On desktop, it stacks in the side panel over the place details. User questions appear as right-aligned bubbles; AI answers are left-aligned, set in the reading font, with source chips and follow-up suggestions below. A status line shows "Searching the web…" while a search is running. Empty state shows the place name and the suggested questions.

- **Timing statuses** (§3.8) use the semantic colors with an icon and text (never color alone). **Day plan** timelines show times in tabular numbers, travel legs between stops, and breaks as their own rows.

- **Long-running AI work** (day plan, photo lookup) shows step-by-step progress text, never a bare spinner, and can be cancelled.



### 5.5 PWA



- Web app manifest, icons, splash, standalone display.

- Service worker (`vite-plugin-pwa` / Workbox) caches the app shell, fonts, icons and thumbnails. Data for offline use (last viewed places, lists, journal, offline packs) is kept by TanStack Query's persisted cache in IndexedDB (§3.13).

- "Add to Home Screen" prompt shown once after the user's second session, dismissible.



### 5.6 Accessibility



- WCAG 2.1 AA: keyboard navigable, screen-reader labels on markers and controls, the list view is a full non-map alternative to the map, focus management on sheet / panel open and close, reduced-motion respected.



---



## 6. Domain Model



Names follow the API rules (snake_case columns, `_uuid` foreign keys). The existing `User`, `PasswordResetToken` and `Document` models stay.



### 6.1 Entities



**User** (existing, extended)

- add: `display_name?`.



**UserPreference** (1:1 with User)

- `user_uuid`, `language` (default `en`), `units` (`METRIC` | `IMPERIAL`), `default_travel_mode` (`WALK` | `BICYCLE` | `DRIVE`), `default_radius_m` (default 1000), `default_categories` (string[]), `theme` (`SYSTEM` | `LIGHT` | `DARK`), `proximity_alerts` (bool), `visit_suggestions` (bool, default true).



**Place** — the internal, normalized POI (one row per real-world place, deduplicated across sources)

- `id`, `google_place_id?` (unique), `wikidata_id?` (unique), `wikipedia_title?`, `wikipedia_lang?`, `name`, `primary_category` (internal enum, see §3.3), `lat`, `lng`, `notability_score`, `source_flags` (which sources contributed), `created_at`, `updated_at`.

- `lat` and `lng` are plain `Float` columns (WGS84 decimal degrees).

- Indexes: `google_place_id`, `wikidata_id`, and a composite index on (`lat`, `lng`) for location lookups.

- **Location lookups** (e.g. "cached places within 1 km", dedup matching in §4.1) use standard Prisma queries — no PostGIS or raw SQL:

  1. Compute a bounding box around the point in code (`Δlat = r / 111_320`, `Δlng = r / (111_320 · cos(lat))`).

  2. Query with a normal Prisma `where`: `lat` between min/max **and** `lng` between min/max (handle the ±180° longitude wrap by splitting into two ranges).

  3. Calculate the exact Haversine distance in code, drop results outside the radius, and sort by distance.

  Put this in one shared geo utility (bounding box, Haversine, distance along a polyline) used by all modules.



**PlaceSourceSnapshot** — cached raw-normalized content per source, with provenance

- `place_uuid`, `source` (`GOOGLE_PLACES` | `WIKIPEDIA` | `WIKIDATA`), `source_id`, `source_url`, `language`, `payload` (JSON, normalized), `fetched_at`, `expires_at`.

- Unique on (`place_uuid`, `source`, `language`).



**PlaceSummary** — AI-generated text

- `place_uuid`, `language`, `length` (`SHORT` | `LONG`), `content`, `source_refs` (JSON: which snapshots / URLs were used), `model`, `prompt_version`, `status` (`READY` | `FAILED` | `NO_SOURCES` | `HIDDEN`), `generated_at`.

- Unique on (`place_uuid`, `language`, `length`, `prompt_version`).



**PlaceList**

- `id`, `user_uuid`, `name` (max 60), `emoji?`, `is_default` (bool), `position`, `item_count`, `created_at`, `updated_at`.

- Unique on (`user_uuid`, `name`). Exactly one `is_default = true` list per user, named "Favorites": created in the registration transaction and protected from rename/delete in the service layer. Index on (`user_uuid`, `position`).



**PlaceListItem**

- `list_uuid`, `place_uuid`, `position`, `snapshot_name`, `snapshot_category`, `snapshot_lat`, `snapshot_lng`, `snapshot_thumbnail_url?`, `added_at`.

- Unique on (`list_uuid`, `place_uuid`). Indexes on (`list_uuid`, `position`) and (`list_uuid`, `added_at`). Deleted with the list (cascade).



**UserPlace** — the user's own data about a place, independent of lists

- `user_uuid`, `place_uuid`, `note?` (max 500), `visited` (bool), `visited_at?`, `created_at`, `updated_at`.

- Unique on (`user_uuid`, `place_uuid`). Index on (`user_uuid`, `visited_at`) for the journal timeline.



**JournalPhoto**

- `id`, `user_uuid`, `place_uuid`, `document_uuid` (template `Document`), `caption?`, `taken_at?`, `created_at`.

- Index on (`user_uuid`, `place_uuid`). Max 10 per user + place. Deleting the row deletes the stored file.



**Route** (saved route)

- `user_uuid`, `name`, `kind` (`ROUTE` | `DAY_PLAN`), `travel_mode`, `origin` (JSON: label, lat, lng, google_place_id?), `destination` (same), `stops` (JSON array, ordered, max 5 for routes / 12 for day plans; each with `place_uuid?`, label, lat, lng, `visit_minutes`, and for day plans `planned_arrival`, `why`, `is_break`), `departure_at?`, `corridor_m`, `categories` (string[]), `plan_input?` (JSON: the day-planner form, for "regenerate"), `encoded_polyline`, `distance_m`, `duration_s`, `created_at`, `updated_at`.

- Timing statuses (§3.8) are computed on read, not stored, because opening hours change.

- Index on (`user_uuid`, `updated_at`).



**BackgroundJob**

- `id`, `type` (e.g. `SUMMARY_PREWARM`, `OFFLINE_PACK_BUILD`), `payload` (JSON), `status` (`PENDING` | `RUNNING` | `DONE` | `FAILED`), `attempts`, `max_attempts`, `run_after`, `locked_at?`, `last_error?`, `created_at`, `updated_at`, `finished_at?`.

- Unique dedupe key `dedupe_key?` (e.g. `summary:{place}:{lang}:SHORT`) so the same job isn't queued twice while pending.

- Index on (`status`, `run_after`).



**PlaceConversation** — a user's Q&A thread about one place

- `id`, `user_uuid`, `place_uuid`, `title` (auto from first question, max 80 chars), `message_count`, `last_message_at`, `created_at`, `updated_at`.

- Index on (`user_uuid`, `last_message_at`) for the Conversations screen and on (`user_uuid`, `place_uuid`, `last_message_at`) to find the latest conversation for a place.

- Deleted with the user (cascade).



**PlaceConversationMessage**

- `id`, `conversation_uuid`, `role` (`USER` | `ASSISTANT`), `content` (text), `citations` (JSON array: `{ title, url, domain, source: WEB | WIKIPEDIA | GOOGLE | WIKIDATA, retrieved_at }`), `status` (`COMPLETE` | `STREAMING` | `STOPPED` | `FAILED`), `used_web_search` (bool), `model?`, `prompt_version?`, `tokens_in?`, `tokens_out?`, `created_at`.

- Index on (`conversation_uuid`, `created_at`). Deleted with the conversation (cascade).



**OfflinePack**

- `id`, `user_uuid`, `name`, `source` (`AREA` | `LIST` | `ROUTE`), `source_id?`, `bbox` (JSON: min/max lat/lng), `language`, `status` (`BUILDING` | `READY` | `FAILED`), `place_count`, `size_bytes`, `built_at?`, `expires_at`, `created_at`.

- Index on (`user_uuid`, `created_at`). The pack payload is assembled on request from existing tables and streamed in pages; it is not stored as a blob. The device copy lives in IndexedDB.



**IntegrationCallLog** (aggregated, not per request)

- `integration`, `sku?`, `date`, `call_count`, `error_count`, `p95_ms`, `tokens?`. Used for the admin usage / health screens.



**AuditLog**

- `actor_uuid?`, `action` (e.g. `auth.login`, `auth.password_reset`, `account.deleted`, `admin.summary_regenerated`), `target_type`, `target_id`, `metadata` (JSON), `ip_hash`, `created_at`.



### 6.2 What is *not* stored



- No location history, breadcrumbs or tracks.

- No raw Google content beyond the caching windows in §4.2.

- No photos from photo lookup (§3.11) unless the user explicitly adds one to their journal.

- No weather data per user (weather is cached per area only).

- No full web page content from Q&A searches — only answers and citations (§4.2). Conversations are never used to train models and are not sent to analytics.



### 6.3 Summary generation flow



1. Place sheet requests `GET /places/:id/summary?lang=xx&length=short`.

2. If a `READY` summary exists for the current `prompt_version` → return it.

3. Otherwise ensure fresh source snapshots (Wikipedia extract, Wikidata facts, Google editorial summary) — fetched in parallel with timeouts.

4. If no usable source text → store `NO_SOURCES`, return that state (UI shows "No detailed information available").

5. Otherwise generate with the AI adapter (streamed to the client on first generation), using a versioned prompt that: forbids facts not in the sources, sets the word limit and language, and returns plain text. Store with `source_refs`.

6. Concurrent requests for the same place/lang/length are de-duplicated so only one generation runs: an in-process map of in-flight promises, backed by the unique constraint on `PlaceSummary` (insert a `GENERATING` row first; a second request that hits the constraint waits for / re-reads the first).

7. **Pre-warming:** when a nearby or route search returns results, create background jobs (see §6.4) to generate short summaries for the top N (default 10) most notable places that don't have one yet, so they're ready by the time the user taps.



### 6.4 Background jobs & infrastructure (no Redis, no BullMQ)



**Do not use Redis, BullMQ, Bull or Bull Board.** Remove them from the template (dependencies, modules, env vars, docker config) as part of the foundation phase. Use only NestJS built-in modules plus Postgres:



- **Job queue:** a Postgres-backed `BackgroundJob` table (see §6.1) processed by NestJS built-ins:

  - `@nestjs/event-emitter` — services emit an event (e.g. `summary.prewarm.requested`); a listener inserts a `BackgroundJob` row and kicks the worker immediately.

  - `@nestjs/schedule` — an `@Interval` worker (default every 5 s) claims pending jobs with an atomic update (`status: PENDING → RUNNING`, `locked_at = now()` in a transaction, small batch, configurable concurrency), runs them, and marks them `DONE` or `FAILED`.

  - Retries with exponential backoff via `run_after`; max attempts configurable (default 3). Jobs stuck in `RUNNING` longer than a timeout are reset to `PENDING` on the next tick (handles crashes/restarts).

  - Jobs are idempotent (e.g. summary generation checks for an existing `READY` summary first).

  - `@nestjs/schedule` `@Cron` jobs for housekeeping: purge expired `PlaceSourceSnapshot` content per §4.2, delete old `DONE` jobs, roll up `IntegrationCallLog`.

- **Caching:** `@nestjs/cache-manager` with its default **in-memory** store for short-lived caches (nearby results, autocomplete). Long-lived caches (source snapshots, summaries) live in Postgres as already modelled.

- **Rate limiting:** `@nestjs/throttler` with its default in-memory storage.

- **Assumption:** the API runs as a **single instance**. In-memory cache and rate limits are per process; if the API is ever scaled to several instances, revisit this (a shared store would be needed).



---



### 6.5 Place Q&A flow



1. Client sends `POST /conversations/:id/messages` (or `POST /places/:id/conversations` with the first question) with `{ content }`. The API validates length, owner scope and rate limit, then stores the `USER` message.

2. The API loads the place context (fresh source snapshots per §6.3 step 3, cached summary) and the last 20 messages of the conversation.

3. It calls the AI adapter with a **versioned Q&A prompt** (answer about this place only, cite every source, say when unknown, prefer Google data for hours, answer language rules, short by default) and the **web-search tool** enabled (max 3 searches per answer, queries biased to place name + locality).

4. The answer **streams** to the client (Server-Sent Events). An `ASSISTANT` message row is created with `status: STREAMING` and updated at the end with the full text, citations, `used_web_search`, model and token counts (`COMPLETE`). If the client disconnects or presses Stop, the partial text is saved as `STOPPED`; on error, `FAILED` (retryable).

5. `message_count`, `last_message_at` and (for the first message) `title` are updated on the conversation. Token and search counts are added to `IntegrationCallLog`.

6. Follow-up suggestions (max 3) are returned with the final stream event; they are not stored.



## 7. API Surface (indicative)



REST, JSON, authenticated with the template's JWT guard unless noted. All list endpoints are cursor-paginated. All coordinates validated (lat −90..90, lng −180..180), radius and corridor clamped to allowed ranges.



| Method & path | Purpose |

|---|---|

| `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password` | Auth (existing template) |

| `GET /me`, `PATCH /me`, `DELETE /me` | Profile, account deletion |

| `GET /me/preferences`, `PATCH /me/preferences` | Preferences |

| `GET /places/nearby?lat&lng&radius&categories&sort&lang` | Merged, deduplicated nearby POIs |

| `GET /places/search?q&lat&lng` | Text search |

| `GET /places/autocomplete?input&session_token&lat&lng` | Autocomplete for search / route fields |

| `GET /places/:id?lang` | Place details (merged sources) |

| `GET /places/:id/summary?lang&length` | AI summary (supports streaming on first generation) |

| `GET /places/:id/photos/:ref?max_width` | Photo proxy (keeps the Google key server-side) |

| `GET /places/:id/conversations` | The user's conversations about this place (latest first) |

| `POST /places/:id/conversations` | Start a conversation, optionally with the first question (streams the answer) |

| `GET /places/:id/questions/suggested?lang` | Suggested starter questions for the place |

| `GET /conversations?cursor&q` | All of the user's conversations (Conversations screen) |

| `GET /conversations/:id`, `GET /conversations/:id/messages?cursor` | Conversation detail and messages (owner-scoped) |

| `POST /conversations/:id/messages` | Ask a question; streams the answer via SSE |

| `POST /conversations/:id/messages/:messageId/retry` | Retry a failed or stopped answer |

| `DELETE /conversations/:id`, `DELETE /conversations` | Delete one / all of the user's conversations |

| `POST /routes/compute` | Compute a route (+ alternatives) for origin / destination / stops / mode |

| `POST /routes/pois` | POIs along a given polyline + corridor + categories |

| `GET /routes`, `POST /routes`, `GET /routes/:id`, `PATCH /routes/:id`, `DELETE /routes/:id` | Saved routes (owner-scoped) |

| `GET /lists`, `POST /lists`, `PATCH /lists/:id`, `DELETE /lists/:id` | Lists (owner-scoped; the default list returns `409` on rename/delete) |

| `GET /lists/:id/items?cursor&sort`, `POST /lists/:id/items`, `PATCH /lists/:id/items/:placeId`, `DELETE /lists/:id/items/:placeId` | List items; `:id` accepts `default` for the "Favorites" list (heart) |

| `GET /places/:id/lists` | Which of the user's lists contain this place (for "Save to list…") |

| `PATCH /me/places/:placeId` | Note, visited, visited date |

| `GET /me/journal?from&to&cursor` | Visited places with notes and photos (timeline + visited map) |

| `POST /me/places/:placeId/photos`, `DELETE /me/places/:placeId/photos/:photoId` | Journal photos |

| `GET /me/journal/recap?from&to&list_id`, `GET /me/journal/export.csv`, `GET /me/journal/export.gpx` | Trip recap data and exports |

| `POST /routes/schedule` | Arrival/leave times and opening-hours status per stop for a departure time |

| `POST /routes/schedule/fix` | Suggested fix: new stop order, new departure time, or stop to remove |

| `POST /day-plans` | Generate a day plan from the form; streams progress events, then the plan (SSE) |

| `POST /day-plans/alternative` | "Suggest another" for one stop of a draft plan |

| `GET /weather?lat&lng` | Current + 48 h hourly forecast (cached per area) |

| `POST /places/identify` | Photo lookup: multipart image + lat, lng, heading?, accuracy |

| `POST /offline-packs/preview` | Place count and estimated size for an area, list or route |

| `GET /offline-packs`, `POST /offline-packs`, `GET /offline-packs/:id`, `DELETE /offline-packs/:id` | Offline packs (build runs as a background job) |

| `GET /offline-packs/:id/data?cursor` | Pack content in pages for download |

| `GET /admin/integrations`, `GET /admin/usage` (incl. Q&A aggregates), `POST /admin/places/:id/summary/regenerate`, `DELETE /admin/places/:id/summary`, `GET /admin/jobs`, `POST /admin/jobs/:id/retry` | Admin (role `ADMIN`) |



### 7.1 Rate limits (defaults, config-driven)



- Nearby / route POIs: 30 requests / min / user.

- Autocomplete: 60 / min / user.

- Summary generation (cache misses only): 40 / hour / user.

- Place questions: 30 / hour and 150 / day per user; web searches: max 3 per answer.

- Day plans: 10 / hour and 30 / day per user. Schedule checks: 60 / min per user.

- Photo lookups: 20 / hour per user.

- Weather: 60 / min per user (served from cache).

- Offline pack builds: 5 / day per user.

- Auth endpoints: per IP + per email, per the template.



---



## 8. Non-Functional Requirements



- **Performance:** nearby results (cache hit) p95 < 400 ms, (cache miss) p95 < 2 s. Cached summary p95 < 200 ms; first-time generation starts streaming in < 2 s. Place Q&A: first status or token within 1.5 s, answer text starts streaming within 4 s p95 when a web search is needed (2 s without). Opening a stored conversation p95 < 300 ms. Schedule check p95 < 1.5 s. Day plan: first progress event < 1 s, full plan p95 < 15 s. Photo lookup p95 < 6 s. A 300-place offline pack downloads in < 60 s on 4G and stays under ≈ 15 MB. Map interactive in < 3 s on a mid-range phone over 4G (Lighthouse mobile performance ≥ 80).

- **Resilience:** if Wikipedia or the AI provider is down, nearby and details still work with Google data only (and vice versa where possible). Each integration has timeouts, retries with backoff and a circuit breaker; failures show partial results, never a blank screen.

- **Battery & data:** use `watchPosition` with sensible `maximumAge`; stop high-accuracy tracking when the tab is hidden; thumbnails sized to the device.

- **Privacy:** location used only transiently; no third-party analytics that receive location; account deletion removes all user data. Privacy page explains which external services receive what (Google: coordinates of searches; AI provider: public place text, plus the user's question text and recent conversation for Q&A — never account details, email or location history; web search provider: search queries generated from the question and place name; AI vision: the lookup photo without EXIF, not stored; weather provider: coordinates rounded to ≈ 1 km). Conversations, journal photos and lists can be deleted by the user at any time; offline packs live only on the device and are removed with "Delete" or on logout.

- **Security:** per build rules — server-side secrets, input validation, owner scoping on every user resource, audit log for auth and admin actions.

- **Internationalization:** UI strings externalized (English in v1); summaries multi-language; units and number/date formatting per locale.

- **Browser support:** latest 2 versions of Chrome, Safari (iOS + macOS), Firefox, Edge, Samsung Internet.



---



## 9. Acceptance Criteria



**Auth & accounts**

- [ ] A new user can register, is logged in automatically and lands on the map.

- [ ] A user can log out, log back in, and reset a forgotten password via email.

- [ ] There is no organization, workspace, team or invite concept anywhere in the UI or API.

- [ ] User A can never read, edit or delete User B's lists, routes, day plans, journal or photos (verified via direct API calls).

- [ ] Deleting an account removes the user's lists, routes, day plans, preferences, place conversations, journal entries and journal photos.

- [ ] Every new user has exactly one list named "Favorites" right after registration.



**Location & nearby**

- [ ] With location allowed, the user's position is shown with an accuracy circle and the map follows them.

- [ ] Panning disables follow mode; "recenter" restores it; "Search this area" fetches POIs for the new area.

- [ ] Walking more than the threshold distance refreshes nearby results automatically; standing still does not trigger repeated requests.

- [ ] With location denied, the user can still search or tap a point and explore around it.

- [ ] Nearby results show on the map with category markers and in a list sorted by the chosen sort; changing radius or categories updates both.

- [ ] A place found in both Google and Wikipedia appears **once**.



**Place details & AI**

- [ ] Opening a place shows photos, practical info and an AI summary of 60–120 words in the user's language, with source links and an AI disclaimer.

- [ ] Opening the same place again returns the cached summary instantly (no new AI call — verified in logs).

- [ ] For a place with no source text, the app shows "No detailed information available" and does not generate a summary.

- [ ] Every statement in a sample of 20 generated summaries can be traced to the cited sources (manual check).

- [ ] With the AI provider disabled, place details still load without the summary and show a friendly message.

- [ ] "Listen" reads the summary aloud.



**Ask about a place**

- [ ] From a place sheet the user can ask a question and receives a streamed answer about that place, in their language, with at least one cited source link.

- [ ] For a question whose answer is not in the stored sources (e.g. current ticket price), the AI performs a web search and cites the web page used; the UI shows "Searching the web…" while it does.

- [ ] When no reliable information exists, the AI says so instead of inventing an answer (checked on a sample of 20 such questions).

- [ ] Closing the app and reopening the same place shows "Continue conversation" with all previous messages; the same conversation is visible on another device logged into the same account.

- [ ] The Conversations screen lists all of the user's conversations by place; deleting one removes it everywhere, and "Delete all conversations" empties the list.

- [ ] User A can never read or delete User B's conversations (verified via direct API calls); admins see only aggregate Q&A usage.

- [ ] Stop keeps the partial answer; a failed answer can be retried.

- [ ] With web search disabled or its budget exhausted, answers still work from stored sources and show the notice.



**Lists & favorites**

- [ ] The heart saves / unsaves a place to "Favorites" from the marker, list row and place sheet; those places show a heart marker on the map.

- [ ] "Save to list…" lets the user add a place to several lists and create a new list inline; places only in other lists show a bookmark marker.

- [ ] The user can create, rename, reorder and delete lists; "Favorites" cannot be renamed or deleted (UI hides the actions, API returns `409`).

- [ ] A list shows its places with note, visited state, search, category filter and sort (incl. custom drag order), and works offline with previously loaded data.

- [ ] No share link or public URL exists for lists.



**Opening hours on routes**

- [ ] With a departure time set, each stop shows arrival time and one of: open, closes during visit, not open yet, closed, hours unknown.

- [ ] A route with a closed stop shows the issue count and "Fix"; applying a suggested re-order removes the issue when one exists.

- [ ] Times are shown in the place's local time zone.



**AI day planner**

- [ ] Filling the form produces a timed plan within the requested window (±15 min), using only real places from the candidates, with no stop scheduled while it's closed (verified on 20 sample plans).

- [ ] With rain forecast and "prefer indoor" on, outdoor stops avoid the rainy hours when indoor alternatives exist.

- [ ] Removing, reordering, "Suggest another" and changing durations update times and re-check hours.

- [ ] A saved plan appears in Routes on another device and can be started like a route.



**Weather & light**

- [ ] The weather chip shows current conditions and sunset time for the map area; the hourly forecast opens on tap.

- [ ] When rain is likely, the banner appears and "Indoor only" filters to indoor categories.

- [ ] Viewpoints show the golden-hour badge in the hour before sunset.



**Photo lookup**

- [ ] Taking a photo of a known nearby landmark opens its place sheet (target ≥ 80 % correct top match on a test set of 30 photos).

- [ ] Low-confidence results show up to 3 candidates; no match shows tips instead of a wrong place.

- [ ] Lookup photos are not stored server-side (verified in storage and logs).



**Journal**

- [ ] Marking a place as visited adds it to the journal timeline and visited map with the date; the date is editable.

- [ ] The "Are you here?" suggestion appears after 2 minutes within 50 m of a saved place, never marks automatically, and can be disabled.

- [ ] The user can attach up to 10 photos per visited place; photos are private and removed when deleted.

- [ ] A recap for a date range renders and can be saved as PDF; CSV and GPX exports download.



**Offline packs**

- [ ] Downloading an area shows a preview (place count, size), progress, and an "Available offline" badge when ready.

- [ ] In airplane mode, the nearby list, place sheets with summaries, lists and journal work from the pack; unavailable features are disabled with a reason.

- [ ] Saves, notes and visited changes made offline appear immediately and sync automatically when back online, including after an app restart while offline.

- [ ] Packs show size and date in Settings and can be updated or deleted; expired packs prompt for an update.



**Routes**

- [ ] A user can create a route with autocomplete origin / destination, up to 5 stops, and walk / bike / drive mode, and sees the polyline with distance and duration.

- [ ] POIs within the corridor appear as numbered custom markers along the route and in a timeline ordered by position along the route with detour estimate.

- [ ] Changing corridor width or categories updates the POIs.

- [ ] "Add as stop" re-routes through the chosen POI.

- [ ] A route saved on desktop appears in the Routes list on the same account on mobile and re-opens with the same parameters.

- [ ] With an active route and location on, the next POI and its distance are shown, and a proximity notice appears when the user comes within the threshold.

- [ ] "Start navigation" opens Google Maps / Apple Maps with the route.



**UX**

- [ ] At 375 px: full-screen map, bottom tab bar (Explore · Routes · Saved · Profile), bottom sheet with snap points, all primary controls reachable with one thumb, no horizontal scroll.

- [ ] At ≥ 1024 px: side panel + map layout, hover linking between list and markers, keyboard shortcuts work.

- [ ] At 768 px: layout is usable with a collapsible side panel.

- [ ] The app installs as a PWA and opens in standalone mode.

- [ ] Google, Wikipedia and weather-provider attributions are visible wherever their content appears.



**Ops & security**

- [ ] No Google server key, AI key or other secret appears in the client bundle or network responses (only the referrer-restricted Maps JS key).

- [ ] Rate limits return `429` with a friendly UI message.

- [ ] Admin can see integration health, usage counts, failed jobs (with retry), and can regenerate or delete a summary. Non-admins get `403` on all admin endpoints.



---



## 10. Phasing (suggested)



1. **Foundation** — remove Redis / BullMQ / Bull Board from the template and add the Postgres job worker (§6.4), auth (reuse template), preferences, app shell with mobile/desktop layouts, map with live location.

2. **Nearby** — Google Places + Wikipedia integration, dedup, caching, markers, list, filters.

3. **Place details & AI** — details merge, Wikidata facts, summary generation + caching + pre-warm jobs, attributions.

4. **Ask about a place** — conversation model, Q&A prompt, web-search integration, streaming answers with citations, Conversations screen, deletion.

5. **Lists & journal** — default "Favorites" list, custom lists, Save to list, notes & visited, journal timeline, photos, recap export.

6. **Routes & opening hours** — compute, POIs along route, saved routes, departure time, schedule & hours check with Fix, on-the-move next-POI & proximity notices, navigation hand-off.

7. **Weather & light** — weather adapter and chip, rain/heat banner, indoor filter, golden-hour badges, forecast on routes.

8. **AI day planner** — form, candidate gathering, structured AI planning, repair pass, editing, saving as a day-plan route.

9. **Photo lookup** — camera entry, candidate ranking with heading, vision matching, result states.

10. **PWA, offline packs, admin, hardening** — service worker, TanStack Query persisted cache and offline mutation queue, offline packs, admin screens, rate limits, budgets, audit log, accessibility pass.



---



## 11. Open Questions / Assumptions



Assumptions made so the build can proceed; revisit if wrong:



- **AI provider:** uses the template's existing AI SDK integration (currently OpenAI). Swappable via config.

- **Language list** for summaries starts with EN, EL, ES, FR, DE, IT.

- **Web search** uses the AI provider's built-in web search tool through the AI SDK when the configured provider supports it (e.g. OpenAI); otherwise a search API adapter. Revisit if cost per answer is too high.

- **Conversation retention:** kept until the user deletes them; automatic expiry is planned for Phase B (§12.6).

- **Google terms for offline packs and hours checks:** confirm with the current Google Maps Platform terms which Place fields may be stored on the device for offline use and for how long. Until confirmed, packs include only `place_id` and coordinates (≤ 30 days) from Google, plus Wikipedia/Wikidata data and AI summaries.

- **Weather provider licensing:** Open-Meteo's free API is for non-commercial use; a commercial deployment needs its paid plan or another provider behind the same adapter.

- **Journal photo storage:** uses the template's existing file storage behind the `Document` module; confirm storage limits (default 10 photos per place, 200 MB per user).

- **Day plan stop limit:** 12 stops max per plan (manually planned routes keep the 5-stop limit).



---



## 12. Phase B (planned, not built in v1)



Features mentioned in this spec but deliberately left out of v1. Each one builds on what v1 already has.



### Consumer features



### 12.1 Share lists by private link



- The owner of a list can create a **private share link** (unguessable token) and revoke it at any time.

- Anyone with the link and an account sees a read-only copy of the list (name, places, map, notes are **not** shared) and can "Save a copy" to their own lists.

- No public profiles, following, comments or reviews.



### 12.2 Turn-by-turn voice navigation



- In-app navigation along a saved route or day plan: next maneuver banner, spoken instructions, automatic re-routing when the user leaves the route.

- Spoken "you are passing *X*" notices for points of interest along the route, reusing the proximity alerts (§3.7) and the existing read-aloud of summaries.

- Hand-off to Google Maps / Apple Maps stays available.



### 12.3 Native iOS and Android apps (Capacitor), with background GPS



Ship TripMe to the App Store and Google Play by wrapping the **same React app** with **Capacitor**. One codebase serves the PWA, iOS and Android. Every device feature goes through a small platform layer in the app (`isNativePlatform()` → Capacitor plugin, otherwise the web API), so features never check the platform themselves.



**Device features that must work natively:**



| Feature | Web (v1) | Native (Phase B) |

|---|---|---|

| Live location (§3.2) | Geolocation API, foreground only | `@capacitor/geolocation`, high accuracy, with the native permission prompts |

| Background location | Not possible | Background geolocation plugin: keeps tracking while the app is closed or the screen is off, for group location sharing, route proximity alerts (§3.7) and "Are you here?" visited suggestions (§3.12) |

| Push notifications (rain alerts, group invites, meeting points, proximity) | Web Push (VAPID) | `@capacitor/push-notifications` via **APNs** (iOS) and **FCM** (Android) |

| Local notifications (proximity, "running late", visit suggestions) | Shown only while the app is open | `@capacitor/local-notifications`, also from background location events |

| Photo lookup (§3.11) | `<input capture>` | `@capacitor/camera` (camera + gallery), EXIF still stripped before upload |

| Compass heading (map cone, photo lookup ranking) | DeviceOrientation, where allowed | Native heading from the motion sensors |

| Haptics | `navigator.vibrate` (Android only) | `@capacitor/haptics` on both platforms |

| Share sheet (list links, recap export) | Web Share API | `@capacitor/share` |

| Invite and share links | Open in the browser | **Universal Links / App Links** open the app directly at the right screen |

| Session storage (refresh token) | Browser storage | Secure storage (Keychain / Keystore) |

| Offline detection | `navigator.onLine` | `@capacitor/network` |

| Offline data (§3.13) | IndexedDB | Same IndexedDB inside the WebView; packs survive app restarts |



**Background location rules:**



- Off by default. The user turns it on per purpose (share with my group, alerts on this route, visit suggestions) and sees why before the OS asks for "Always" permission.

- A persistent notification on Android and the blue location indicator on iOS show while it is on. One tap turns it off.

- Battery-aware: distance filter (default 50 m walking / 250 m driving), lower accuracy when stationary, automatic stop when the route, plan or group sharing ends.

- The §3.2 privacy rule still holds: no location history stored server-side. Group sharing keeps only each member's latest position, as in v1.



**API changes:**



- A **device token** model per user and device (platform `ios` / `android` / `web`, token, app version, last seen), registered on login and removed on logout and account deletion.

- The notifications module sends through one interface with **Web Push** and **FCM/APNs** adapters (FCM can deliver to both platforms), so every existing notification (rain alerts, group invites, etc.) reaches native devices without changes to the senders.

- Notification payloads carry a deep link so a tap opens the right screen (place sheet, group, route).



**Release:**



- App Store and Play Store listings, icons, splash screens, privacy manifest and the background-location justification both stores require.

- The PWA stays fully supported; native apps are an addition, not a replacement.

- Web code updates ship to the native apps with each store release (optionally via live updates for web-only changes).



### 12.4 Offline map tiles



- Offline packs (§3.13) also store the base map for the pack area, so the map renders without data.

- Needs a map provider whose terms allow offline tiles (Google Maps JS does not); likely a vector-tile provider used only for offline mode.



### 12.5 UI in more languages



- Translate the UI into the same languages as AI summaries (EN, EL, ES, FR, DE, IT). Strings are already externalized (§8), so this is translation plus locale switching in settings.



### 12.6 Automatic expiry of place conversations



- Optional setting: delete place conversations older than 30 / 90 / 365 days, or never (default: never). Runs as a housekeeping job.



### Agency edition (B2B SaaS for travel agencies and tour operators)



Sell TripMe to travel agencies and trip organisers who run group trips. The traveller keeps the same app; the agency gets tools to run trips through it. These features build on the v1 travel groups (invites, live location sharing, meeting points), day plans, routes, push notifications, rain alerts, AI Q&A and the journal.



**Pricing model:** per traveller per trip (e.g. €2–5), or per active guide per month, so agencies pay only in the season and can pass the cost on to customers. White-label (§12.9) and paid extras (§12.11) are higher-tier add-ons.



**Build order:** §12.7 first (everything else needs it), then §12.8 and §12.10 (a sellable product), then §12.9 and §12.11 as add-ons.



### 12.7 Agency workspace and guide console



- New tenancy layer: **Organization → Trips → Groups**. Roles inside an organization: `OWNER`, `GUIDE` (tour leader) and `TRAVELLER`. Consumer accounts keep working as today; a user can belong to one or more organizations' trips.

- Agency staff manage trips on desktop: dates, groups, guides, traveller list (import from CSV or invite by phone/email, reusing the group invite flow).

- Owners add staff by email. An existing account joins at once; anyone else gets an emailed invite link (valid 14 days). Opened signed out, it offers sign-up (email filled in and locked; the account joins on creation) or sign-in, then accept. Opened signed in, it accepts in one tap, but only for the invited email. Owners see open invites in the team list and can copy or cancel them.

- **Guide console:** live map of every traveller on the trip who shares their location (extends v1 group location sharing).

- **Headcount at the meeting point:** "Bus leaves at 17:00, 3 not here yet". Shows who is missing and how far away they are, with one-tap call or message.

- Traveller data is visible to the organization only for the duration of the trip; location sharing ends automatically when the trip ends.



### 12.8 Itinerary builder that reaches every traveller's phone



- The agency builds the **day-by-day itinerary** on desktop: stops, meeting times and places, hotel, transfers, free time. Reuses day plans (§3.9) and routes (§3.7).

- Every traveller on the trip gets the itinerary in the app, available offline (§3.13).

- **Live changes:** when the agency or guide edits the plan, travellers get a push notification ("Lunch moved to 13:30, meet at the fountain").

- During free time, travellers use the normal explore, Q&A and day-planner features around them.

- Replaces PDFs and WhatsApp groups.



### 12.9 White-label app and AI guide with the agency's own content



- Branding per organization: logo, colours, app name and custom domain; travellers install "Acme Tours" and never see TripMe. With Capacitor (§12.3) this can extend to branded store apps.

- **AI guide grounded in the agency's knowledge:** the agency uploads guide notes, FAQs, dress codes, tipping advice and partner venues. Place Q&A (§3.5) uses this content first, then sources and web search, and cites it.

- Travellers can ask "your guide" anything at any hour, so the tour leader stops answering "what time is dinner?" 40 times a day.



### 12.10 Safety and operations alerts



- **Announcements:** guide-to-group broadcasts by push notification, with SMS fallback (phone numbers already exist for group invites).

- **Weather-aware replanning:** rain alerts suggest swapping outdoor and indoor stops; the guide approves with one tap and travellers are notified.

- **Drift alert:** the guide is notified when a traveller is more than a set distance from the group or missed a meeting point (uses background location, §12.3).

- **SOS button** and a per-traveller **emergency card**: insurance, allergies, emergency contact, hotel address in the local language.

- Strong selling point for school trips and senior groups.



### 12.11 Paid extras on the map and branded post-trip recap



- **Partner places and optional excursions:** the agency pins partner restaurants, tastings, boat trips, etc. on the map with a "Book / Add to my trip" action. Agencies earn commission; TripMe can take a share or charge for the feature.

- **Branded post-trip recap:** at the end of the trip every traveller gets a recap from the journal (§3.12): map, photos, places visited, in the agency's branding.

- The recap includes a **review request** and a **"next trip" offer**, driving repeat bookings and reviews.



### 12.12 Agency edition: what is built (Dec 2026)



The native apps (§12.3) are built as far as the agency edition needs them:

- Capacitor 8 iOS and Android projects, with background location and push through FCM (device tokens stored as push subscriptions, so every notification reaches them).

- App links.

- Agency-branded builds.



Setup, push keys (`FIREBASE_SERVICE_ACCOUNT`), signing and store notes: docs/Native_Apps.md. The rest of §12.3 (native camera, haptics, share sheet, secure token storage, route-proximity and visit background alerts) is not built.



§12.7–§12.11 are built, except billing. Where the build differs from or narrows the plan above:



- **Console (`/console`):** works in the active agency, chosen in the switcher at the top of the sidebar and saved in a cookie (no agency id in the address; links for a given agency add `?agency=<id>`, and old `/agency/…` links redirect). With no agency yet it offers "Create your agency"; the old "Your agencies" list page is gone. The console is a dashboard with a sidebar on desktop, and a top bar, drawer and alerts bell on phones. Pages:

  - Overview: today's meeting points with headcount, open alerts, booking requests, and trips running this week.

  - Trips, with tabs Groups / Itinerary / Announcements / Safety / AI notes / Recap.

  - Customers, Alerts, Partners & extras, AI guide, Team and Settings.

- **CRM:** everyone invited to an agency trip becomes a customer automatically, matched by account, email or phone; existing details are never overwritten.

  - Staff add customers by hand, tag them, keep notes, filter by "came back" (repeat customers), export CSV and invite a customer to another trip.

  - A person can be a customer of several agencies, and staff of one agency while travelling with another.

- **Itinerary:** entries per day: time, kind, place with coordinates, local-language address, outdoor flag and an optional group. Edits notify travellers ("Lunch moved to 13:30"). Notifications can be turned off while drafting.

  - Travellers see the plan, hotel card ("Show to driver"), guides and announcements on `/trip/:id`. Today's stops appear numbered on the map.

  - The trip is kept in the device cache for 30 days, so it works offline. Staff data (customers, emergency cards) is never cached on the device.

- **White-label:** app name, colour, logo, website, support phone and review link.

  - Travellers on an agency trip, and anyone opening the app on the agency's custom domain, see the brand: colours, logo and tab title.

  - On the custom domain the app installs as the agency's own: the API serves a web manifest (`/branding/manifest.webmanifest?host=`) and a square icon built from the logo, or the agency's initial on its colour when there is no logo (`/branding/icon`). Tab title, favicon, theme colour and sign-in/sign-up copy use the agency's name.

  - Custom domain setup is self-serve. After saving the domain, Settings shows the DNS records to add:
    - a TXT record `_tripme.<domain>` = `tripme-verify=<token>` that proves ownership;
    - a CNAME to the app's host (`CUSTOM_DOMAIN_CNAME_TARGET`, default `cname.vercel-dns.com`; Vercel shows the project's own `<hash>.vercel-dns-017.com`).
  - Only subdomains (trips.acme.com) are accepted: a bare domain (acme.com) can't take a CNAME, so it is refused when saved (`AGENCY_DOMAIN_NOT_SUBDOMAIN`).
  - The API checks DNS through public resolvers. It checks every minute for the first hour, every 10 minutes for 3 days, then every 6 hours; live domains are rechecked every 6 hours. Owners can also press "Check now".
  - Status goes `pending` → `connecting` (records found, HTTPS not ready yet) → `active`. A failed lookup changes nothing; removed records take the domain offline.
  - With `VERCEL_TOKEN` and `VERCEL_PROJECT_ID` (plus `VERCEL_TEAM_ID` for a team), a verified domain is added to the Vercel project automatically, and removed when it changes.
  - Branding, the manifest, the icon and CORS serve a domain only once it is verified. A domain verified by one agency can't be claimed by another; an unverified claim can be taken over.
  - Forms that ask for a place (partners, itinerary) use Google Places search (`POST /places/address`). The hotel's address in the local language is filled in for the traveller's taxi card.

  - **Branded store apps:** `npm run native:brand -- --host <domain> --app-id <id>` (in `app/`) turns the native projects into the agency's app: app ID, name, icon, splash, colour, and the agency's branding inside. Signing, Firebase config and the store listing stay per agency (docs/Native_Apps.md).

- **AI guide:**

  - The agency writes notes, either agency-wide (AI guide page) or for one trip (the trip's AI notes tab). Trip notes come first.

  - Place Q&A cites them as "AGENCY".

  - "Ask your guide" on the trip page answers from the trip's itinerary, announcements, hotel and notes, and keeps recent questions as context.

- **Safety:**

  - Announcements: push notification to the whole trip or one group. With SMS fallback on, travellers the push didn't reach get a text. SMS needs the Twilio env vars (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`); without them the option shows as unavailable.

  - Drift alert: distance from the guide, or from the group's median position when no guide shares. It clears itself when the traveller is back.

  - Missed meeting point: the app checks every 5 minutes, after a 5-minute grace period.

  - Weather replanning: the app checks hourly, with a 60% rain threshold. It suggests swapping with a later, dry, indoor stop or meal; one tap applies it, and the suggestion is refused if the plan changed meanwhile.

  - SOS: one open per traveller; the traveller can cancel it.

  - Emergency card: visible to staff only while the trip runs.

  - **Background location (native apps):** a traveller turns on "Keep sharing when the app is closed" in the group (off by default, explained before the OS prompt). The phone keeps reporting its position (at most every 30 s or 50 m) with the screen off, so drift and missed-meeting alerts work with the phone in a pocket; it stops when sharing or the trip ends. In the browser, sharing still works only while the app is open.

- **Extras and recap:**

  - Partner places show as star pins. "Book / Add to my trip" creates a request; staff confirm or decline it and the traveller is notified. *Commission tracking is not built.*

  - The recap (`/trip/:id/recap`) is sent as a notification the day after the trip ends. It includes the places and photos from the traveller's journal, the review link (per trip or agency-wide) and an optional next-trip offer.

- **Known gaps, left on purpose:**

  - The 20-group cap counts ended trips.

  - A traveller can be in two groups of the same trip.

  - Billing is not built.

