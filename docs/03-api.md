# 03 · REST API

Base URL `/api`. JSON in and out. Errors: `{ "error": { "code": "VALIDATION_ERROR", "message": "Plain-English message", "fields": { "rentRwf": "Enter an amount between 10,000 and 1,000,000 RWF." } } }`. Status codes: 400 validation, 401 not logged in, 403 wrong role or not the owner, 404 not found, 409 conflict (e.g. email taken), 429 too many attempts.

Legend: 🌐 anyone · 🎓 student · 🏠 landlord (own resources only) · 🛡 admin

## Auth
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /auth/register | 🌐 | `{ role: STUDENT\|LANDLORD, fullName, email, phone?, password }` (phone required for landlords). Sets session cookie. |
| POST | /auth/login | 🌐 | `{ email, password, remember? }`. `remember` keeps the login for 30 days; otherwise it ends when the browser closes. Suspended accounts get 403 with a clear message. Limited to 10 failed attempts per 15 minutes (429). |
| POST | /auth/google | 🌐 | `{ credential, remember?, role?, phone? }`. `credential` is the Google ID token from the Google button; the API checks it with Google (`GOOGLE_CLIENT_ID`) and needs a verified email. An account with the same Google id or email is signed in (Google is linked to it). Administrators get 403 (password only); suspended accounts get 403. A new person gets `{ needsAccount: true, fullName, email }` until the request includes `role` (and `phone` for landlords); then the account is created (201) with an unknown password, which "Forgot password?" can replace. 503 when Google sign-in is not set up. Shares the login limit. |
| POST | /auth/logout | 🌐 | Clears cookie. |
| GET | /auth/me | 🌐 | Current user or `null`. |
| POST | /auth/forgot-password | 🌐 | Always 200 ("If an account exists…"). Dev: reset link logged to console. Links last 1 hour and work once. Limited to 5 requests per 15 minutes (429). |
| POST | /auth/reset-password | 🌐 | `{ token, password }`. Ends every session for that user. |
| PATCH | /me | 🎓🏠🛡 | Update name, email, phone. |
| POST | /me/password | 🎓🏠🛡 | `{ currentPassword, newPassword }`. Keeps this session and ends the others. |
| GET | /me/email-preferences | 🎓🏠🛡 | `{ emailNotifications }` (on by default). |
| PATCH | /me/email-preferences | 🎓🏠🛡 | `{ emailNotifications: boolean }`. When on, every notification is also emailed (see Notifications). |
| GET | /me/contact-preferences | 🏠 | The landlord's current choices. |
| PATCH | /me/contact-preferences | 🏠 | `{ allowPhone, allowWhatsapp, allowInApp }`; at least one must stay on. |

## Properties (public)
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /properties | 🌐 | Approved only. `q` matches the sector, cell or village name, the title or the landmark; `locationId` is a sector code. Query: `q, locationId, minRent, maxRent, maxDistance, types=SINGLE,SHARED, layout=any\|self\|shared, water, electricity, privateBath, security, rooms=any\|1\|2, availableOnly, sort=recommended\|price-asc\|price-desc\|distance, page, pageSize`. Returns `{ items, total, page, pageSize }`. |
| GET | /properties?ids=a,b | 🌐 | The listings with these ids, for the Compare, Saved and Recently viewed lists kept on the device. Same approved-only rule. |
| GET | /properties/counts | 🌐 | Takes the same filters as `/properties`. Returns how many approved listings each filter option would show with the other filters kept: `areas, budgets, distances, types, layouts, facilities, rooms, availability`. |
| GET | /properties/featured | 🌐 | 3 most recently approved available listings. Every listing summary has `coverUrl` and `photoUrls`, which holds all public photos with the cover first. |
| GET | /properties/:id | 🌐 | Approved only for the public; owner and admin can see any status. Records a view for logged-in students. Includes landlord display name and only the enabled contact methods. |
| POST | /properties/:id/reports | 🌐 | `{ reason, details? }`; notifies admins. |
| GET | /locations | 🌐 | The sectors that have approved listings, nearest to campus first: `{ items: [{ id (sector code), name, distanceKm }] }`. For the search filters and the landing page. |
| GET | /areas | 🌐 | `?parent=&page=&pageSize=` (max 50). The places inside `parent`, A to Z, or the provinces without it. Each has `code, level, name, parentCode, centre {lat,lng}, bbox [w,s,e,n], outline` for the map. 400 for a code that is not digits. |
| GET | /areas/:code/path | 🌐 | The place and every place above it, largest first. 404 "This place is not in the list. Choose it again." |
| POST | /search/parse | 🌐 | `{ text }` → filters object (smart search; also used by the header search). |

## Student
| Method | Path | Notes |
|---|---|---|
| GET/POST/DELETE | /me/saved, /me/saved/:propertyId | Save is idempotent. |
| GET | /me/saved/ids | Only the ids, for hearts and counts on every page. |
| POST | /me/saved/merge | `{ propertyIds }` from guest localStorage after login. |
| GET / DELETE | /me/history | Recently viewed + recent searches; DELETE clears both. |
| POST | /me/history/restore | `{ views, searches }`; puts cleared history back, for Undo. |
| POST | /me/searches | `{ label, filters }` |
| GET | /me/inquiries | Student's inquiries with last message and replied flag. |
| GET | /me/inquiries/:id | 🎓 One of your own inquiries with the landlord's name and every message. |
| POST | /me/inquiries/:id/messages | 🎓 Write again in one of your own conversations ({ message }, 1 to 2,000 characters). The inquiry becomes NEW for the landlord, who gets a notification. 409 LISTING_REMOVED if the listing was deleted. Returns the updated conversation. |
| POST | /properties/:id/inquiries | 🎓 `{ message }` (≥ 10 chars). Creates inquiry + first message, notifies landlord. |

## Landlord
| Method | Path | Notes |
|---|---|---|
| GET | /landlord/summary | Totals: properties, available, occupied, pending, changes requested, drafts, new inquiries; recent inquiries; the five most recently updated listings. |
| GET | /landlord/properties | `?filter=all\|available\|occupied\|pending\|changes\|drafts`, `availability=all\|available\|occupied`, `status=all\|DRAFT\|PENDING\|APPROVED\|CHANGES_REQUESTED\|REJECTED\|REMOVED`, `q` (title or sector, up to 100 characters), `sort=updated-desc\|updated-asc`. They all combine. Each row has `type` and `updatedAt`. Also returns `counts` for every `filter` value. |
| GET | /landlord/properties/:id | The wizard's view: saved answers over the live listing, and photos. |
| POST | /landlord/properties | Creates a DRAFT (wizard step 1 autosave). |
| PATCH | /landlord/properties/:id | Partial update (autosave). Editing an APPROVED listing does not change it until submit. |
| POST | /landlord/properties/:id/photos | multipart, max 10 photos, jpg/png/webp, ≤ 5 MB each. |
| PATCH | /landlord/properties/:id/photos | `{ order: [photoId…], coverId }`. Takes effect on submit. |
| DELETE | /landlord/properties/:id/photos/:photoId | Takes effect on submit. |
| POST | /landlord/properties/:id/photos/:photoId/restore | Undo for removing a photo. |
| POST | /landlord/properties/:id/submit | Validates all steps; sets PENDING; notifies admins. |
| PATCH | /landlord/properties/:id/availability | `{ availability }`; returns previous value for Undo; notifies students who saved it. |
| DELETE | /landlord/properties/:id | Soft delete. `POST /landlord/properties/:id/restore` for Undo. |
| GET | /landlord/inquiries | `?status=all\|new\|handled` and `q` (student name or property title). `lastMessage` includes `createdAt`. |
| GET | /landlord/inquiries/:id | Thread, with the property's cover photo, sector, rent and review status. Student contact details are not included. |
| POST | /landlord/inquiries/:id/messages | Reply; marks HANDLED; notifies student. |
| PATCH | /landlord/inquiries/:id | `{ status }` |

## Admin
| Method | Path | Notes |
|---|---|---|
| GET | /admin/summary | Counts (pending reviews, open reports, open identity checks, new support messages, listings, students, landlords), the 5 oldest pending listings, 5 open reports, the 5 oldest new support messages and the 7 latest activity rows. |
| GET | /admin/listings | `?status=PENDING\|CHANGES_REQUESTED\|APPROVED\|REJECTED\|REMOVED&page=` (default PENDING, oldest first). Drafts and deleted listings are never listed. Includes `counts` per tab. |
| GET | /admin/listings/:id | The full listing plus landlord contact, review note and a 4-item checklist: rent 10,000–400,000 RWF, at least 3 photos, area within 5 km, description of 60+ characters. |
| POST | /admin/listings/:id/approve | Approve, request changes and reject work only from PENDING or CHANGES_REQUESTED (409 otherwise). Each notifies the landlord and writes an ActivityLog row. |
| POST | /admin/listings/:id/request-changes | `{ note }` required |
| POST | /admin/listings/:id/reject | `{ note }` required |
| POST | /admin/listings/:id/remove | `{ note }` required; optional `reportId` to resolve it too. APPROVED listings only; also deletes students' saved rows. |
| GET | /admin/users | `?role=all\|student\|landlord&q=&page=`. Admin accounts are not listed. |
| GET | /admin/users/:id | Adds phone and the number of listings or inquiries. |
| PATCH | /admin/users/:id/status | `{ status: ACTIVE\|SUSPENDED }`; admins cannot change their own (403). Logged. |
| GET | /admin/reports | Listing reports. `?status=open\|RESOLVED\|DISMISSED&reason=&page=`, with `counts`. See "Reports" below. |
| GET | /admin/support | `?status=NEW\|IN_PROGRESS\|RESOLVED&q=&page=` (default NEW, oldest first; the others newest first). `q` searches name, email and message. Includes `counts` per status for the same search. |
| GET | /admin/support/:id | The message, the sender's account (role) if they were signed in, and every reply. 404 if missing. |
| POST | /admin/support/:id/replies | `{ message (1–2000) }`. Saves the reply, emails it to the sender through the `mailer`, sends a SUPPORT_REPLIED notification if they have an account, moves NEW to IN_PROGRESS and is logged. |
| PATCH | /admin/support/:id | `{ status }`. Logged when it changes. The web offers Undo. |
| GET | /admin/settings | The platform settings, with who changed them last and when. |
| PUT | /admin/settings | `{ supportEmail, supportPhone ('' or 9+ digits), announcementOn, announcementText (≤ 300, required when on), announcementTone: INFO\|WARNING }`. Logged as SETTINGS_CHANGED. |

## Notifications
| Method | Path | Notes |
|---|---|---|
| GET | /notifications | Any signed-in role. Current user's, newest first, paginated, with `unreadCount`. Each item: `{ id, type, text, link, read, createdAt }`. |
| POST | /notifications/:id/read | Returns `{ unreadCount }`. Someone else's notification answers 404. |
| POST | /notifications/read-all | Returns `{ unreadCount: 0 }`. |

Every notification is also emailed by the API's email outbox, which runs every 30 seconds: it sends notifications not yet emailed (availability changes only after the 60-second Undo window), skips people who turned emails off, suspended accounts and `@demo.ur` addresses, and tries a failed send again up to 5 times. Email goes through SMTP when `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` are set in `apps/api/.env` (Gmail: smtp.gmail.com, 465, an App Password), otherwise it is printed to the API console. Password reset links and support replies use the same mailer; Contact support messages go to the support email from the admin Settings page.

Events that create one (Phase 7): inquiry received (landlord), landlord reply (student), listing submitted (landlord, and every active admin), availability changed on an approved listing (every student who saved it; a second change inside the 60-second Undo window takes the first notice back instead), new report (every active admin). Listing approved / changes requested / rejected / removed are sent by the admin actions in Phase 6.

## Support
| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | /support | 🌐 | `{ name, email, topic, message (10–2000) }`. Saved as a `SupportMessage` (with the account if signed in) for the admin Support inbox, sent to the support team through the `mailer` (printed to the API console in development), logged as an `ActivityLog` row, and every active admin gets a SUPPORT_RECEIVED notification. 5 per 15 minutes per address. `topic` is SEARCH, ACCOUNT, LISTING or PROBLEM. |
| GET | /settings | 🌐 | `{ supportEmail, supportPhone, announcement: { text, tone } \| null }`. The banner shown on every page and the contact shown on Help & support. |

Every moderation and landlord action writes an `ActivityLog` row.


## Advanced features (December 2026)
Every list is paginated (`?page=&pageSize=`, default 20, max 50). Every body is checked with the zod schemas in `packages/shared`. Role and ownership are checked on the server: someone else's item answers 404. Workflow changes use the item's status and `updatedAt`, so a second, conflicting change answers 409. Every workflow writes a history row, and every admin decision writes an `ActivityLog` row. All times are Kigali time (UTC+2).

### Map and filters
`GET /properties` also takes `furnished=any|yes|no`. Each item carries `coords` (`{ lat, lng }` from the landlord's pin, or `null`; coordinates are never made up), `furnished` and `landlordChecked`. Listings hidden by an admin are left out.

### Viewings
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /properties/:id/viewing-slots | 🌐 | The landlord's upcoming free times (empty when none are set; the page then offers any half hour from 08:00 to 17:30 over the next 14 days). |
| POST | /properties/:id/viewings | Student | `{ date, time, message? }` (Kigali date and `HH:MM`). At least 1 hour ahead, at most 60 days, on the half hour. One active request per student and listing (409), no booking on an occupied listing, and no time that clashes with a confirmed viewing. |
| GET | /me/viewings | Student | `?scope=upcoming\|requests\|past\|all`, with `counts`. |
| GET | /me/viewings/:id | Student | |
| POST | /me/viewings/:id/cancel · /reschedule · /accept-proposal | Student | `{ note? }` · `{ date, time, note? }` · nothing. |
| GET | /landlord/viewings | Landlord | Same scopes and counts. |
| GET | /landlord/viewings/calendar | Landlord | `?from=YYYY-MM-DD`, one week. |
| GET · POST · DELETE | /landlord/viewings/slots[/:id] | Landlord | Free times: `POST { date, times[] }` returns `{ added }`. |
| POST | /landlord/viewings/:id/confirm · /reject · /propose · /cancel · /outcome | Landlord | `reject`/`cancel { note? }`, `propose { date, time, note? }`, `outcome { outcome: COMPLETED\|NO_SHOW }` (only after the start time). |
| GET | /admin/viewings | Admin | Read only, `?status=&page=`. |

Statuses: PENDING, CONFIRMED, REJECTED, RESCHEDULE_REQUESTED, CANCELLED, COMPLETED, NO_SHOW. A reminder notification goes to both sides the day before a confirmed viewing (deduplicated).

### Applications
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /properties/:id/applications | Student | `{ message (20–1000), moveInDate?, stayMonths?, sharePhone, shareEmail }`. One active application per student and listing (409). Not on occupied listings. |
| GET | /me/applications[/:id] | Student | `?scope=open\|action\|closed\|all`, with `counts`. |
| POST | /me/applications/:id/withdraw · /reply · /confirm-move-in | Student | `reply { message }` answers a request for information. |
| GET | /landlord/applications[/:id] | Landlord | Contact details only when the student chose to share them. |
| POST | /landlord/applications/:id/decision | Landlord | `{ decision: UNDER_REVIEW\|INFO_REQUESTED\|ACCEPTED\|REJECTED, note }` (note needed for information requests). Only the allowed changes (409 otherwise). Accepting never changes the listing's availability. |
| POST | /landlord/applications/:id/confirm-move-in | Landlord | MOVED_IN when both sides have confirmed. |
| GET | /admin/applications | Admin | Read only. |

Statuses: SUBMITTED, UNDER_REVIEW, INFO_REQUESTED, ACCEPTED, REJECTED, WITHDRAWN, MOVED_IN.

### Reviews
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /properties/:id/reviews | 🌐 | `?sort=newest\|highest\|lowest&page=`, with a `summary` (`average`, `count`, `distribution`, `categories`). Only published reviews; authors are shown by first name. |
| GET | /properties/:id/reviews/eligibility | Student | `{ canReview, basis: TENANT\|VISITOR\|null, reason, mine }`. TENANT = an accepted or moved-in application ("Verified tenant"); VISITOR = a completed viewing ("Visited the property"). |
| POST | /properties/:id/reviews | Student | `{ rating 1–5, body, condition?, cleanliness?, communication?, accuracy?, water?, electricity?, living? }`. One per student and listing. |
| PUT · DELETE | /me/reviews/:id | Student | Own reviews only. `GET /me/reviews` lists them. |
| POST | /reviews/:id/report | Signed in | `{ reason, details? }`; one report per person and review. |
| GET | /landlord/reviews | Landlord | Reviews of their listings. Landlords cannot change reviews. |
| GET · POST | /admin/reviews · /admin/reviews/:id/moderate | Admin | `{ action: HIDE\|RESTORE\|REMOVE, note }`. |

### Roommate matching (`/roommates`, students only)
`GET · PUT /profile`, `PATCH /profile/status { status: ACTIVE\|PAUSED }`, `POST · DELETE /profile/photo`, `GET /matches?minScore=&page=`, `GET /profiles/:userId`, `POST /profiles/:userId/report`, `POST /profiles/:userId/request { message? }`, `GET /requests`, `POST /requests/:id/respond { accept }`, `POST /requests/:id/cancel`, `POST /requests/:id/end`, `GET · POST /requests/:id/messages`. The score (0–100) is budget 25, area 20, room type 10, move-in date 15, room sharing 10 and lifestyle (sleep, tidiness, noise, guests, smoking) 20, returned with its parts. It never uses age, gender, religion, origin, health or other sensitive details. Messages work only on an accepted connection. Paused or hidden profiles never appear in matches. Email and phone are never returned.

### Notifications
| Method | Path | Notes |
|---|---|---|
| GET | /notifications/preferences | `{ emailNotifications, items: [{ category, inApp, email }] }`. |
| PATCH | /notifications/preferences | `{ category, inApp, email }`. Turned-off categories are hidden from the bell and the list, and are not emailed. Account messages (password resets) always go out. |

Each notification has a `category` (MESSAGES, VIEWINGS, APPLICATIONS, ROOMMATES, SAVED, LISTINGS, VERIFICATION, REPORTS, REVIEWS, SUPPORT, GENERAL) and an optional `dedupeKey`, unique per user, so a repeated event never sends two. Search alerts: `GET /me/alerts`, `POST /me/searches/:id/alert { alert }` (up to 10). A newly approved listing that matches an alert sends one notification.

### Landlord identity checks
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /landlord/verification | Landlord | Current status, the latest request with its history, and earlier requests. The ID number is shown masked (`•••• 5123`); only admins see it in full. |
| POST | /landlord/verification | Landlord | Multipart: `legalName`, `idType`, `idNumber`, `propertyRole`, `notes?`, `kinds` (JSON, one per file) and `documents` (PDF, JPG or PNG, 5 MB each, up to 5). Files go to private storage (`apps/api/private`), never `uploads`. One open request at a time (409). |
| GET | /landlord/verification/documents/:id | Landlord | Their own documents only. |
| GET | /admin/verifications[/:id] | Admin | `?status=open\|VERIFIED\|REJECTED\|SUSPENDED\|all&page=`. |
| GET | /admin/verifications/:id/documents/:documentId | Admin | Download, `Cache-Control: no-store`; each opening is written to the audit log. |
| POST | /admin/verifications/:id/decision | Admin | `{ decision: UNDER_REVIEW\|VERIFIED\|REJECTED\|INFO_REQUIRED\|SUSPENDED, note }` (note needed except for UNDER_REVIEW and VERIFIED), following `VERIFICATION_DECISIONS`. Never automatic. Approved landlords show "Identity checked by admin" on their listings; the word "verified" is never used for listings. |

### Reports
| Method | Path | Who | Notes |
|---|---|---|---|
| POST | /properties/:id/reports | 🌐 | `{ reason, details?, email? }`. Reasons: FAKE_PROPERTY, INCORRECT_PRICE, MISLEADING_IMAGES, ALREADY_OCCUPIED, SUSPICIOUS_LANDLORD, DUPLICATE_LISTING, INCORRECT_INFORMATION, OTHER. A signed-in reporter gets `{ id, tracked: true }`. |
| GET | /me/reports | Signed in | Your reports, their status and the public updates (internal notes are never returned). |
| POST | /me/reports/:id/reply · /evidence | Signed in | `reply { message }`; `evidence` multipart, up to 3 files per report (JPG, PNG or PDF, 5 MB), private storage. |
| GET | /admin/reports/:id | Admin | Full report, evidence list, history with internal notes. |
| POST | /admin/reports/:id/decision | Admin | `{ decision: UNDER_INVESTIGATION\|INFO_REQUIRED\|RESOLVED\|DISMISSED, note }` (note needed except for UNDER_INVESTIGATION), following `REPORT_DECISIONS`. Removing the listing uses `POST /admin/listings/:id/remove` with `reportId`. |
| POST | /admin/reports/:id/notes | Admin | `{ note }`, internal. |
| GET | /admin/reports/:id/attachments/:attachmentId | Admin | Download, logged. |
| POST | /admin/listings/:id/hide · /unhide | Admin | `hide { note, reportId? }`. Hidden listings disappear for students; the landlord sees "Hidden by admin" and is told why. |
| GET · POST | /admin/content-reports · /admin/content-reports/:id/decision | Admin | Reports on reviews and roommate profiles. `?status=OPEN\|RESOLVED\|DISMISSED&kind=all\|profile\|review`. Decision `{ decision: RESOLVED\|DISMISSED, note, hide }`. |

Report statuses: SUBMITTED, UNDER_INVESTIGATION, INFO_REQUIRED, RESOLVED, DISMISSED.

### Analytics and audit
| Method | Path | Who | Notes |
|---|---|---|---|
| GET | /admin/analytics | Admin | Totals, counts by status for listings, viewings, applications, reports and identity checks, and six months of new students, applications and viewings. |
| GET | /admin/audit-log | Admin | `?target=&q=&page=`, newest first. Read only. |
| GET | /landlord/analytics | Landlord | Per listing: views, saves, inquiries, viewings, applications, average rating. |
