# 01 · Product specification

## Goal
Help UR-CST students find suitable, available accommodation near campus easily, confidently and with less effort. The pilot covers neighbourhoods within about 5 km of UR-CST (Nyarugenge, Kigali).

## Roles
| Role | Who | Main goals |
|---|---|---|
| Student (primary) | New, out-of-Kigali, current and international UR-CST students | Find affordable rooms close to campus, understand facilities, compare, save, contact landlords |
| Landlord (secondary) | Property owners, some with limited tech experience | Publish rooms with photos, set rent and availability, answer students |
| Administrator | Platform team | Review and approve listings, handle reports, manage users, monitor activity |

Guests (not logged in) can search, view, save and compare. Saved and compare lists for guests live in localStorage and are merged into the account at login. Sending an in-app message needs a student account. Administrator accounts are never created through public registration (seed or CLI only).

## Out of scope for the MVP
Rent payment, rental contracts and nationwide listings. Viewings never reserve a room, take payment or make a contract, and the app says so wherever they are offered. Push notifications (in-app and email only).

## Screens (match `reference/prototype.html`)
**Public & auth:** 1 Landing · 2 Login · 3 Registration (role step, then form) · 4 Forgot / reset password. Login and the registration form also offer "Continue with Google" for students and landlords (not administrators); a new Google user chooses student or landlord, and landlords add a phone, before the account is created.
**Student:** 5 Search & filters · 6 Property details · 7 Saved · 8 Compare · 9 Recently viewed & search history · 10 Contact landlord / inquiry · 11 Student dashboard · 12 Account & preferences
**Landlord:** 13 Dashboard · 14 My properties · 15 Add / edit wizard (5 steps) · 16 Preview · 17 Student inquiries · 18 Account & preferences
**Admin:** 19 Dashboard · 20 Listing review (list + detail) · 21 Users · 22 Reported properties · Support messages (list + detail) · Neighbourhoods · Platform settings
**Shared:** 24 Notifications (bell dropdown + page) · 25 Empty/error/loading/confirmation states · 26 Help & support (FAQ + contact form)

## Key behaviours by screen
### Landing
Two-row header: logo · smart search bar · Dark mode · Listen · Aa Text menu · Language menu · Login / Sign up. Second row: Home, Find Housing ▾ (presets), Saved Properties (count), Compare (count), How It Works, For Landlords ▾, Support. Hero with Location / Max budget / Room type fields that open visible pick lists, then Search. Featured Accommodation (3 cards), How It Works band, four trust items, footer.

Smart search understands phrases like "Kiyovu single room under 100,000 within 2 km" (location, room types, max budget, distance, self-contained, private bathroom, security, water, electricity, available). Unknown text becomes a free-text location search.

### Search & filters
- Filters (visible sidebar on desktop, drawer on mobile, all as chips or toggle tiles): neighbourhood, budget presets + exact min/max sliders, distance presets + slider, room type (multi), layout (any / self-contained / shared), must include (water, electricity, private bathroom, security), rooms (any / 1 / 2+), availability (all / available only).
- Results count updates live; applied-filter chips with ×; Clear all; sort chips (recommended = available first then closest, price low/high, closest); grid/list toggle.
- Empty state offers Increase budget (+30,000), Expand distance (+1 km), Remove facility & type filters, View all; each one updates results immediately.
- Each search is saved to history (for logged-in students; localStorage for guests).

### Property card
Rent (RWF/month), distance from UR-CST, availability badge, title, type, layout, 2–3 facility chips, save heart, Listen, View details, Compare toggle.

### Property details
"On this page" chips (Photos, Price & availability, Facilities, About, Location, Landlord) with scroll-spy. Gallery with prev/next, thumbnails and fullscreen. Price panel shows availability **and** review badges separately, with the note that approval does not confirm today's availability. Facilities as icon + text + included/not included. Description with Show more. Location: the village, cell, sector and district, a Mapbox map with the house pin, the CST gate and the walking route, Get directions (Google Maps) and Walking route from campus, walking time, landmark and the landlord's directions. Landlord card showing only the contact methods the landlord enabled. Save, Add to compare, Contact landlord, Report a problem. Sticky contact bar on mobile. Viewing adds to Recently viewed.

### Contact landlord
Method cards (phone with copy, WhatsApp link with prefilled message, in-app message). In-app message: prefilled "Hello, I am a UR-CST student interested in this room (…). Is it still available?", at least 10 characters, creates an Inquiry and notifies the landlord.

### Landlord wizard
Steps: 1 Basic info (title ≥ 5 chars, type cards, rooms chips, description ≥ 30 chars) · 2 Location (province, district, sector, cell and village as dropdowns, each enabled once the one above is chosen, with a Mapbox map beside them that zooms to and outlines each choice and lets the landlord tap a place to choose it; then the exact pin, placed by tapping the map, dragging, "Use my current location" or the North/South/West/East buttons; landmark required, address optional) · 3 Rent & facilities (rent 10,000–1,000,000 RWF with quick-pick amounts, availability, water/electricity/security toggles, bathroom, layout) · 4 Photos (1+ required, preview, remove with Undo, set cover, reorder) · 5 Review with Edit links per section. Draft autosaves (server-side DRAFT listing). Preview as student. Submit asks for confirmation then sets PENDING and notifies admins. On an approved listing the button reads Publish changes: the edits go live straight away and the listing stays approved.

### Admin
Listing review tabs (Pending, Changes requested, Approved, Rejected, Removed). Detail page with a checklist (realistic rent, 3+ photos, inside pilot area, description explains what is included). Approve / Request changes (note required) / Reject (reason required), all confirmed. Users: search, filter by role, view, suspend/reactivate (confirmed). Reports: open/resolved, view, inspect listing, resolve (note required), remove listing (reason required). Support: every Contact support message is saved; tabs New / In progress / Resolved with counts, search, open a message, reply by email (the sender also gets a notification if signed in; a reply moves New to In progress), mark in progress, mark resolved (confirmed) and reopen, each with Undo. Neighbourhoods: the official sectors that are UR-CST neighbourhoods, nearest to campus first, each with its district, distance and number of listings; add one by picking from the sectors not yet added (chips), remove one with no listings (confirmed, with Undo); a sector with listings says why it cannot be removed. Landlords can only choose villages in these sectors. Settings: a site announcement (on/off, text up to 300 characters, Information or Warning style, live preview) shown at the top of every page and hideable by each reader, and the support email and phone shown on Help & support. Saving is confirmed, offers Undo and is recorded in Recent activity.

## Required end-to-end journeys (become Playwright tests)
**A – Student:** home → search → max rent 100,000, single room, within 2 km → results → open a property → view photos and facilities → save → compare with another → contact landlord (in-app message).
**B – Landlord:** log in → dashboard → Add accommodation → fill all steps with validation → photos → review → preview → submit → listing shows Pending review → mark occupied → Undo.
**C – Admin:** log in → dashboard → pending listings → open one → approve → the listing appears in student search → open reports → view and resolve one.

## Seed data
Use the same demonstration data as the prototype, with each listing placed in a real village in its neighbourhood (so some distances differ from the prototype): 3 demo landlords, 13 properties (11 approved, 2 pending), 11 users, 4 inquiries, 3 reports, notifications and activity. All people and phone numbers are fictional (`+250 700 000 1xx`). Demo logins: `student@demo.ur`, `landlord@demo.ur`, `admin@demo.ur`, password `demo1234`. The exact values are in the `PROPERTIES_SEED`, `USERS_SEED`, etc. constants inside `reference/prototype.html`.

## Advanced features (added December 2026)
- **Map:** Search has Grid, List and Map views. The map shows a price marker for each listing with a landlord pin (listings without one stay in the list beside it), a preview card and every search filter, including the new Furnished filter. Distance is from UR-CST.
- **Viewings:** students book a 30-minute visit from the landlord's free times (or any half hour 08:00–17:30). Landlords confirm, decline, suggest another time and record whether the student came, in a list or a week calendar. Reminders the day before.
- **No housing applications** (removed on 2026-12-12 at the project owner's request). A student who wants a room contacts the landlord directly with Contact landlord (phone, WhatsApp or an in-app message), and can book a viewing first.
- **Roommates:** a profile, matches with a compatibility score and its reasons (no sensitive attributes), requests, connections, messages only after both accept, report and pause.
- **Notifications:** categories with in-app and email switches, the bell and page as before, search alerts from Recently viewed & search history.
- **Identity checks:** landlords send ID documents; an admin approves, rejects, asks for more or suspends. Approved landlords show "Identity checked by admin", never "verified".
- **Reports:** more reasons, evidence, My reports for the reporter, admin investigation with internal notes, hide/restore listing and suspend landlord.
- **Reviews:** 1–5 stars plus categories from students with a completed viewing ("Visited the property"). Older reviews marked "Verified tenant" keep that label. Edit and delete your own; report; admin moderation.
- **Dashboards:** admin Analytics, Audit log, Viewings, Identity checks and Reviews pages; landlord Performance page.

