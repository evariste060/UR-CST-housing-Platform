# UR-CST Student Housing Platform — Final Project Report

Dec 12, 2026 · @Evariste Nkurunziza

## Project Details

| Item | Details |
| --- | --- |
| Project | UR-CST Student Housing Platform |
| Course | Human-Centered Design |
| Institution | University of Rwanda, College of Science and Technology, School of ICT |
| Author | NKURUNZIZA Evariste, Year 3 Computer Science |
| Group members | **\[To add: names and registration numbers\]** |
| Lecturer | **\[To add\]** |
| Submission date | **\[To add\]** |
| Source code | https://github.com/evariste060/UR-CST-housing-Platform |

**Notes for completing this draft:** the technical facts (features, architecture, database, technologies, security and automated test results) now come from the finished system. Text in **\[brackets\]** still marks facts only the project team has: group members, lecturer, interview details and quotes, usability test results and screenshots. Replace each one before you submit, and delete this note.

## Abstract

UR-CST students struggle to find affordable, safe accommodation near campus. Listings are scattered, unchecked and hard to compare. This project designed and built the UR-CST Student Housing Platform, a web platform with three portals: students search and compare rooms, landlords list and manage properties, and administrators review every listing before students can see it.

The design followed a Human-Centered Design process. We interviewed students and landlords, built personas and journey maps, started from a clickable HTML prototype, then built the platform as a full web application (React, Node.js/Express and PostgreSQL) and tested it with users. Key features include search and filters by location, budget, distance and room type; an official village and map pin for every listing, with distance and walking route to campus; viewing booking; roommate matching; landlord identity checks; listing review, student reports and reviews; in-app and email notifications; and accessibility tools on every page (dark mode, high contrast, text size, readable fonts, read-aloud, and English, Kinyarwanda and French). **\[To add: one sentence on the main usability test result, for example task success rate.\]**

**Keywords:** student housing, Human-Centered Design, usability, accessibility, web platform, University of Rwanda

## Table of Contents and List of Figures

**\[Generate the table of contents and list of figures when exporting to Word: References → Table of Contents, and References → Insert Table of Figures.\]**

## 1. Introduction

### 1.1 Background of the Project

Many UR-CST students live off campus and rent rooms in nearby neighbourhoods such as Nyarugenge, Muhima, Kimisagara and Kiyovu. Finding a room usually depends on word of mouth, notice boards, social media groups and brokers. Students rarely see checked photos, real prices or the distance to campus before they visit.

Landlords have the opposite problem. They have rooms to rent but no reliable way to reach students, especially at the start of each semester.

This project, carried out for the Human-Centered Design course, addresses both sides with a single platform built around the needs of students, landlords and the university.

### 1.2 Project Objectives

The main objective is to design and build a user-centred web platform that helps UR-CST students find suitable, trustworthy accommodation near campus.

The specific objectives are to:

1. Understand how students and landlords currently search for and offer housing, through interviews.
2. Turn those findings into clear user requirements, personas and journey maps.
3. Design and build a working platform with separate portals for students, landlords and administrators.
4. Build trust into the platform through listing review, landlord identity checks, student reports and reviews.
5. Make the platform accessible to users with different needs, devices and languages.
6. Evaluate the platform with real users and improve it based on their feedback.

### 1.3 Scope of the Project

**In scope:**

- Accommodation search near UR-CST, with filters for location, budget, distance, room type and facilities, and a "smart search" that understands phrases such as "Kiyovu single room under 100,000 within 2 km"
- Property details with photos, an official village, a map pin, distance and walking route to campus
- Saved properties, side-by-side comparison (2 to 4 properties), recently viewed rooms and search history
- Contacting landlords by phone, WhatsApp or in-app message; booking viewings; leaving reviews; reporting misleading listings
- Roommate matching between students
- A landlord portal to add and manage properties, answer inquiries, set free viewing times, see performance and complete an identity check
- An administrator portal to review listings, check landlord identities, handle reports, manage users, answer support messages, set a site announcement, view analytics and keep an activity log
- In-app and email notifications
- Accessibility features: dark mode, high contrast, text size, font choice, line spacing, focus highlight, read-aloud, and English, Kinyarwanda and French

**Out of scope:**

- Online rent payment, deposits and signing of rental contracts
- Room booking or reservation (saving a room or booking a viewing does not reserve it)
- Housing applications (students contact the landlord directly instead)
- Housing outside the City of Kigali and for institutions other than UR-CST
- A native mobile app and push notifications; the platform is a responsive web application

### 1.4 Report Organization

Chapter 2 states the problem and the proposed solution. Chapter 3 describes the users and what our research found about their needs. Chapter 4 explains the design process, from personas to prototype. Chapter 5 presents the system design. Chapter 6 walks through the interface, including accessibility features. Chapter 7 reports the usability testing and automated testing. Chapter 8 concludes and recommends future work.

## 2. Problem and Proposed Solution

### 2.1 Problem Statement

UR-CST students have no single, trusted place to find accommodation near campus. They spend time and money visiting rooms that do not match their budget, are farther than expected, or look different from what was described. Landlords, in turn, struggle to reach students directly and depend on brokers. No one checks that listings or landlords are genuine, which exposes students to misleading offers.

### 2.2 How Students Find Housing Today

| Current method | How it works | Main weaknesses |
| --- | --- | --- |
| Word of mouth | Friends and senior students share rooms they know about | Limited choice; depends on who you know |
| Social media groups | Landlords and students post rooms in WhatsApp or Facebook groups | Posts get buried; no filters; no checks |
| Brokers | Agents show rooms for a fee | Extra cost; prices may be inflated |
| Walking the neighbourhood | Students look for "room for rent" signs | Slow, tiring and costly in transport |
| Notice boards | Printed adverts near campus | Outdated quickly; little detail |

**\[To add: confirm or adjust these methods using your interview findings, and cite any source you use.\]**

### 2.3 Proposed Solution

The UR-CST Student Housing Platform brings students, landlords and administrators together in one web application:

- **Students** search rooms by location, budget, distance and room type, see the distance and walking route to campus on a map, save and compare properties, contact landlords by phone, WhatsApp or in-app message, book viewings in the landlord's free times, find compatible roommates, leave reviews after a completed viewing and report misleading listings.
- **Landlords** add properties in a five-step wizard (basic information, official village and map pin, rent and facilities, photos, review), mark each listing available or occupied, reply to inquiries, set free viewing times and confirm or reschedule viewings, see how their listings perform, and complete an identity check.
- **Administrators** review every new listing before students can see it, check landlord identity documents, handle reports through a full workflow, manage users, answer support messages, publish a site announcement, view analytics and see a log of important actions.

Trust is built in at each step: a new listing is visible to students only after an administrator approves it, and the approval and the room's availability are always shown as two separate badges.

### 2.4 Expected Outcomes

- Students find suitable rooms faster and with fewer wasted visits.
- Students trust listings more, because each new listing is reviewed by an administrator and landlords can have their identity checked.
- Landlords reach students directly, without depending on brokers.
- Students who want to share find compatible roommates and split the rent.
- Users with visual, reading or language needs can use the platform on equal terms.
- The university gains a pilot it can extend to other campuses.

## 3. Users and Needs

### 3.1 Target Users

| User group | Who they are | Main goal on the platform |
| --- | --- | --- |
| Students | UR-CST students looking for off-campus accommodation, including first-years new to Kigali | Find a safe, affordable room near campus quickly |
| Landlords | Property owners renting rooms or houses near UR-CST | Reach students and fill rooms with less effort |
| Administrators | University or platform staff running the pilot | Keep listings accurate and users safe |
| Visitors (guests) | Anyone not signed in | Browse, save and compare approved listings before creating an account |

### 3.2 User Research Methodology

We used semi-structured interviews, which let us follow up on what each person said while covering the same core topics.

- **Participants:** **\[To add: e.g. X students (years, gender mix) and Y landlords\]**
- **When and where:** **\[To add: dates; on campus, by phone or online\]**
- **Duration:** **\[To add: average minutes per interview\]**
- **Consent:** participants were told the purpose of the study and agreed to take part; names are not reported.
- **Analysis:** we wrote each finding on a note and grouped similar notes into themes (affinity mapping).

The interview guide is in Appendix A.

### 3.3 Research Findings

The table lists the themes we expected and the platform features designed for them. **Replace the evidence column with what your participants actually said, with a short quote or count for each.**

| Theme | Evidence from interviews | Design response |
| --- | --- | --- |
| Distance and transport cost matter most | **\[To add\]** | Distance from campus on every card; map with walking route and walking time; distance filter |
| Budget is fixed and tight | **\[To add\]** | Budget presets and exact min/max; rent shown in RWF per month on every card; roommate matching to share costs |
| Photos and descriptions are often misleading | **\[To add\]** | Admin approval with a checklist before publishing; "Report this listing" for students; reviews from students who visited |
| Students fear scams and fake landlords | **\[To add\]** | Landlord identity check, shown as "Identity checked by admin" |
| Students want to compare before visiting | **\[To add\]** | Saved properties, Compare page, viewing booking |
| Landlords miss messages and calls | **\[To add\]** | Inquiries inbox, unread badges, in-app and email notifications |
| Some users prefer Kinyarwanda or French, or have low vision | **\[To add\]** | Three languages, text size, fonts, high contrast, dark mode, read-aloud |

### 3.4 Requirements

Each requirement traces back to a finding in 3.3.

**Functional requirements**

| ID | Requirement | User |
| --- | --- | --- |
| FR1 | Register, log in and log out with a role (student, landlord or admin); students and landlords can also continue with Google; reset a forgotten password by email | All |
| FR2 | Search listings by keyword, location, budget, distance, room type and facilities | Student, visitor |
| FR3 | View property details: photos, rent, room type, facilities, official village, map pin, distance and walking route to campus | Student, visitor |
| FR4 | Save properties and compare 2 to 4 of them side by side | Student, visitor |
| FR5 | Contact a landlord by phone, WhatsApp or in-app message, and book a viewing in the landlord's free times | Student |
| FR6 | Leave a review after a completed viewing, and report a misleading listing | Student |
| FR7 | Create a roommate profile, see compatible students, send requests and message after both agree | Student |
| FR8 | Add, edit and remove properties with photos, an official village and a map pin | Landlord |
| FR9 | Mark listings available or occupied, with Undo, and filter own properties by availability and review status | Landlord |
| FR10 | Reply to inquiries, set free viewing times, confirm, reschedule or complete viewings | Landlord |
| FR11 | Submit an identity check with documents | Landlord |
| FR12 | Approve, request changes to, reject or remove a listing, with a required note for every decision except approval | Admin |
| FR13 | Check landlord identities, handle reports, hide roommate profiles, manage users and answer support messages | Admin |
| FR14 | Record important actions in an activity log and show platform analytics | Admin |
| FR15 | Send in-app and email notifications for messages, viewings and listing decisions, with a setting to turn emails off | All |

**Non-functional requirements**

| ID | Requirement |
| --- | --- |
| NFR1 | Usability: a first-time student can find and contact a landlord without help |
| NFR2 | Accessibility: body text at least 16px, contrast at least 4.5:1, status never shown by colour alone (icon + word), touch targets at least 44 × 44px, keyboard navigation with visible focus, read-aloud |
| NFR3 | Language: the whole interface is available in English, Kinyarwanda and French |
| NFR4 | Responsiveness: works on phones, tablets and laptops (checked at 1440, 768, 390 and 320px wide, with no sideways scrolling) |
| NFR5 | Security: hashed passwords, role-based access checked on the server, validation of all input, protected identity documents |
| NFR6 | Performance: search results load in under **\[X\]** seconds on a typical student connection; every list is paginated (20 items by default, at most 50) **\[To add: measured load time\]** |
| NFR7 | Trust: no new listing is visible to students before admin approval, and listings are never labelled "verified" |

## 4. Design Process

We followed the five Human-Centered Design stages: Empathize, Define, Ideate, Prototype and Test. Chapter 3 covered Empathize and Define; this chapter covers Ideate and Prototype, and Chapter 7 covers Test.

### 4.1 Personas

The personas are composites built from the interviews, not real individuals. **\[Adjust names and details to match your findings.\]**

| Persona | Profile | Goals | Frustrations |
| --- | --- | --- | --- |
| Aline, first-year student | 19, new to Kigali, limited budget, uses a smartphone | A safe room within walking distance of campus | Does not know the neighbourhoods; afraid of scams; brokers charge fees |
| Eric, final-year student | 23, moving out of a shared room, wants privacy | Compare a few single rooms before visiting | Photos online do not match reality; wasted transport money |
| Derrick, landlord | Owns several rooms in Nyarugenge | Fill rooms quickly at the start of semester | Relies on brokers; misses calls; hard to show rooms to many students |
| Admin, pilot coordinator | Staff member running the pilot | Keep listings honest and users safe | Fake or misleading listings damage trust in the pilot |

### 4.2 User Journey: Finding a Room

The journey below follows Aline before and after the platform.

| Stage | Before the platform | With the platform |
| --- | --- | --- |
| Search | Asks friends, scrolls social media groups | Searches by location, budget, distance and room type |
| Shortlist | Notes phone numbers on paper | Saves rooms and compares them side by side |
| Contact | Calls landlords or a broker; many do not answer | Calls, sends a WhatsApp message or an in-app message; the landlord gets a notification |
| Visit | Travels to rooms that turn out unsuitable | Books a viewing in the landlord's free times, only for rooms that fit, and follows the walking route |
| Decide | Unsure if the landlord is genuine | Sees an approved listing, the "Identity checked by admin" badge and reviews from students who visited |
| Share costs | Searches for a roommate among friends | Finds compatible students with roommate matching |
| After the visit | No way to warn other students | Leaves a review or reports a misleading listing |

### 4.3 Ideation and Key Design Decisions

We brainstormed many ideas and kept those that answered a research finding at low cost.

| Decision | Reason | Alternative we rejected |
| --- | --- | --- |
| Admin approves every new listing before it goes live | Students' biggest fear was misleading or fake listings | Publish immediately and moderate after complaints |
| Edits to an already approved listing publish straight away | Landlords should not wait for a new review to fix a price or a photo; the change is logged | Sending every edit back to review |
| Availability and admin approval shown as two separate badges | Approval does not confirm a room is free today | One combined status |
| Never label a listing "verified"; use "Approved by admin" and "Identity checked by admin" | The platform cannot guarantee a room; the words must not overpromise | A "Verified" badge |
| Every listing has an official village and a map pin | Distance and transport cost drove most choices; the pin gives a real distance and walking route | Showing only the neighbourhood name |
| Separate portals for students, landlords and admins | Each group has different tasks; one menu for all would confuse | One shared dashboard |
| "Saving a room does not reserve it" stated clearly | Avoids students believing a room is booked | Adding online reservation, out of scope |
| Students contact landlords directly instead of applying | A formal application added steps without helping students get a room faster | Housing applications (built, then removed) |
| Pick-one chips and cards instead of typing where possible | Faster on phones and fewer errors | Free-text fields and dropdowns |
| Accessibility tools on every page, not hidden in settings | Users with low vision or reading difficulty need them before logging in | Accessibility settings only after login |
| Landlord identity check | Builds trust without requiring a full legal process | No checks |

### 4.4 Prototyping

We first built a fully clickable HTML prototype instead of static Figma mockups. Our Figma account was a free plan with view-only access, so a coded prototype let us iterate freely. It also let test participants click through real flows, which gives more realistic feedback than static screens. We then built the real application from the approved prototype, phase by phase.

The platform uses demonstration data (for example "Aline K. (demo)", fictional phone numbers and `@demo.ur` email addresses) so that every flow can be tested without real personal information.

| Version | Main changes | Why |
| --- | --- | --- |
| v1: clickable prototype | One HTML file with all screens for the three roles, sample data, display settings and read-aloud | To agree layout, wording and behaviour before building, and to test flows cheaply **\[To add: feedback from early prototype tests\]** |
| v2: working application (Nov 6–9, 2026) | Database, sign-in with roles, the student, landlord and admin portals, notifications, and English, Kinyarwanda and French | To move from a prototype to a platform that stores real data and enforces the rules on the server |
| v3: refinement (Nov 7 – Dec 8, 2026) | New visual design, official village picker and Mapbox maps with walking routes, Sign in with Google, email notifications, admin Support and Settings pages, phone numbers with country codes | Distances by neighbourhood name were too rough; users missed in-app messages; sign-up had too many steps **\[To add: user feedback that caused each change\]** |
| v4: final (Dec 12, 2026) | Viewing booking, roommate matching, landlord identity checks, a full report workflow, reviews, analytics and an interactive map; housing applications removed; edits to approved listings publish straight away; admin "My account" page | To answer the remaining trust and cost needs, and to simplify contacting a landlord **\[To add: test feedback\]** |

## 5. System Design

### 5.1 System Overview

The platform is a web application with one public site and three role-based portals. Visitors browse approved listings on the public site and can save and compare them without an account. After logging in, each user lands in the portal for their role: Student, Landlord Portal or Admin Portal. All portals share the same data, so a landlord's new listing appears in the admin's review queue and, once approved, in student search results straight away.

### 5.2 System Architecture

The system follows a three-tier architecture: a presentation layer in the browser, an application layer that holds the business rules, and a data layer that stores records and images. The diagram below shows the parts and how they connect.

&#91;embedded content: Figure: System architecture · three layers\]

- **Presentation layer:** a React single-page application (Vite, React Router, TanStack Query, Tailwind CSS). It shows the public site and the three portals, and Mapbox maps.
- **Application layer:** a REST API in Node.js with Express. It checks the session and role, validates every input with shared zod schemas, applies the product rules, writes the activity log and sends notifications. A background outbox sends notification emails every 30 seconds.
- **Data layer:** PostgreSQL 16, accessed through the Prisma ORM. Listing photos are stored as files behind a small storage interface (so they can move to cloud storage later); identity documents and report evidence go to a separate private folder.

Every portal calls the same application layer, so a rule such as "no new listing is visible before approval" is enforced once for all users. The web app and the API share one package of types and validation rules (`packages/shared`), so the browser and the server check input in the same way.

### 5.3 Main System Modules

| Module | Responsibilities | Used by |
| --- | --- | --- |
| Authentication | Sign up, log in (email and password, or Google), log out, roles, forgotten password, password change | All |
| Listing search | Smart search, filters, sorting, featured listings, recently viewed, search history | Students, visitors |
| Places and maps | Official places of the City of Kigali (province → district → sector → cell → village), map pins, distance and walking route to campus, interactive map of listings | All |
| Property management | Five-step add/edit wizard with autosaved drafts; photos; availability with Undo | Landlords |
| Listing review | Pending, Changes requested, Approved, Rejected and Removed states, with a review checklist | Admins |
| Inquiries | In-app messages between students and landlords | Students, landlords |
| Viewings | Landlord's free times, booking, confirming, rescheduling, cancelling and completing viewings | Students, landlords |
| Roommate matching | Roommate profiles, compatibility score, requests and messages | Students |
| Reviews and reports | Ratings and comments from students who completed a viewing; reports of listings, reviews and roommate profiles with evidence and status history | Students, landlords, admins |
| Identity checks | Landlord submits documents; admin approves or rejects with a reason | Landlords, admins |
| Notifications | In-app alerts with unread counts; emails; per-category email settings | All |
| Support and settings | Contact support messages and replies; site announcement; support contact details | All, admins |
| Analytics and activity log | Platform and landlord statistics; record of admin and landlord actions | Admins, landlords |
| Accessibility and display | Dark mode, high contrast, text size, fonts, line spacing, highlight, read-aloud, language | All |

### 5.4 Database Design

The database has 32 tables (Prisma models). The main entities and their relationships are below. **\[Add your ER diagram as a figure.\]**

| Entity | Key fields | Relationships |
| --- | --- | --- |
| User | id, full name, email, phone, password hash, role, status, Google id, email notifications | One role per user; a landlord has one LandlordProfile |
| LandlordProfile | user id, contact methods (phone, WhatsApp, in-app) | Belongs to a landlord |
| Area | code, name, level (province to village), parent, outline | 1 province, 3 districts, 35 sectors, 161 cells and 1,162 villages of the City of Kigali |
| Property | id, landlord id, title, room type, rent (whole RWF), facilities, village code, latitude, longitude, distance to campus, availability, review status | Belongs to a landlord and a village; has many photos |
| PropertyPhoto | id, property id, URL, order | Belongs to a property |
| SavedProperty | student id, property id | Links students and properties |
| PropertyView, SearchHistory | user id, property or search, date | Recently viewed rooms and past searches |
| Inquiry, InquiryMessage | student id, property id, status; messages | A student's conversation with a landlord |
| ViewingSlot, ViewingAppointment, ViewingEvent | landlord's free times; student, property, time, status; history | A student books a visit |
| PropertyReview, ReviewEvent | student id, property id, rating, comment, status | A student reviews a property after a completed viewing |
| Report, ReportEvent, ReportAttachment | reporter, property, reason, status; history; evidence files | A student reports a listing |
| ContentReport | reporter, review or roommate profile, reason, status | Reports of reviews and roommate profiles |
| LandlordVerification, VerificationDocument, VerificationEvent | landlord id, status, documents, history | Landlord identity check |
| RoommateProfile, RoommateRequest, RoommateMessage | preferences and budget; requests between students; messages | Roommate matching |
| Notification, NotificationPreference | user id, type, text, link, read, emailed; email choices by category | Sent to a user |
| ActivityLog | actor id, action, target, timestamp | Records actions |
| PasswordReset | user id, token hash, expiry | Forgotten password links |
| SupportMessage, SupportReply, PlatformSettings | contact form messages and replies; announcement and support details | Help & support and admin settings |

Money is stored as whole Rwandan francs (an integer), and distances in kilometres with one decimal. Listings are soft-deleted, so a landlord can undo a deletion.

### 5.5 Technologies Used

| Layer | Technology |
| --- | --- |
| Front end | React 18, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS 4 |
| Back end | Node.js 22, Express 5, TypeScript, zod 4 for validation, JSON Web Tokens, bcrypt, multer for uploads, nodemailer for email |
| Database | PostgreSQL 16 (run in Docker during development), Prisma ORM |
| Maps and places | Mapbox GL JS and Mapbox Directions; official place boundaries from the NISR "Rwanda Admin Boundaries and Villages" dataset; campus gate location from OpenStreetMap |
| Read-aloud | Browser Web Speech API (speechSynthesis) |
| Sign-in | Google Identity Services (Continue with Google) |
| Email | SMTP (Gmail) through nodemailer; printed to the console in development |
| Testing | Vitest, Supertest, Testing Library, Playwright, axe-core (accessibility checks) |
| Hosting | Not deployed yet; planned: web app on Vercel, API on Render or Railway, database on Neon **\[Update if you deploy before submission\]** |
| Design and tools | Visual Studio Code, Git and GitHub, npm workspaces (monorepo), ESLint and Prettier, Claude Code as a coding assistant **\[Keep or remove according to your course rules\]** |

### 5.6 System Workflows

The most important workflow is the listing lifecycle, because it is what makes listings trustworthy. A landlord submits a new property; it stays hidden until an admin approves it. The diagram below shows each state.

&#91;embedded content: Figure: Listing lifecycle · five review states\]

A listing with requested changes, or a rejected one, goes back to Pending review after the landlord edits and resubmits it. When a landlord edits a listing that is already approved, the changes are published straight away and recorded as "listing updated" in the activity log. An approved listing can still be removed by an admin, for example when a student report is upheld; it then disappears from search and from students' saved lists.

Other workflows follow the same pattern:

1. **Contact and inquiry:** a student calls, sends a WhatsApp message or sends an in-app message; for an in-app message the landlord is notified, replies, and the inquiry leaves "Waiting for your reply".
2. **Viewing:** the landlord sets free times; the student books one; the landlord confirms or proposes another time; after the visit the landlord marks it completed. A viewing never reserves the room.
3. **Review:** a student whose viewing was completed can rate and review the property, then edit or delete the review later; the landlord sees the reviews of their listings, an admin moderates them, and any signed-in user can report a review.
4. **Report:** a student reports a listing with a reason and optional evidence; it appears in the admin's "Needs your attention" list; the admin reviews it, records each step, and can remove the listing.
5. **Identity check:** a landlord submits identity documents; an admin approves or rejects them with a reason. Approved landlords' listings show "Identity checked by admin", which does not vouch for the rooms.
6. **Roommate matching:** a student creates a roommate profile and sees other students sorted by a compatibility score (budget, area, move-in date, room type, sharing and lifestyle); a request must be accepted before the two can message each other.

### 5.7 Security Measures

- **Passwords** are stored as salted bcrypt hashes, never as plain text. Changing or resetting a password signs out the account's other sessions.
- **Sessions** are a signed JSON Web Token in an httpOnly, SameSite=Lax cookie that scripts in the page cannot read. A session lasts one day, or 30 days if the user ticks "Remember me", and users can log out from every page.
- **Role-based access control** is checked on the server for every request, along with ownership; a student cannot open landlord or admin pages or data. Suspended accounts cannot log in.
- **Input validation** on the server with zod schemas protects against malformed data; the database is accessed only through Prisma's parameterised queries. Uploaded photos are checked by their content, not only their name.
- **Rate limits** slow down guessing: 10 login attempts, 5 password-reset requests, 5 reports and 5 support messages per 15 minutes.
- **Personal data** is limited: a landlord chooses which contact methods students see; roommate profiles show only a first name and the first letter of the last name, never an email or phone number; identity documents and report evidence are stored privately, visible only to admins, and every time an admin opens one it is logged.
- **Activity log** records who approved, rejected or removed a listing, and when.
- **Secrets** (database password, email password, map and Google keys) are kept in environment files that are never committed.
- **Demo data** is used for testing, so no real personal information is needed.
- **Planned for deployment:** HTTPS for all traffic (cookies are marked Secure in production) and CSRF protection if cookies ever have to work across sites.

## 6. Interface Walkthrough

This chapter follows the order a new user meets the platform: the public homepage, sign-in, the student pages, the Landlord Portal and the Admin Portal. It ends with the accessibility features available across all of them and a complete list of supported features.

### 6.1 Homepage

The homepage opens with the promise "Find Your Next Home Near UR-CST" and a search bar with three filters: Location, Max Budget and Room Type. The top bar holds a keyword search, the accessibility controls (dark mode, read-aloud, text size and language) and the Login and Sign Up buttons. The menu links to Find Housing, Saved Properties, Compare, How It Works, For Landlords and Support.

Below the hero, "Featured Accommodation" shows recently added rooms, with a clear note that saving a room does not reserve it.

&#91;image: Public homepage of UR-CST Housing\]

Figure 1: Public homepage with search filters and accessibility controls

### 6.2 Authentication Screens

New users first choose their account type, Student or Landlord, then fill in a short form with their name, email, phone (with a country picker, Rwanda +250 first) and password, or sign up with Google. The Log in page offers "Continue with Google" above the email form, a "Remember me" option and a "Forgot password?" link that sends a reset link by email. Errors appear next to the field and say how to fix them, for example when an email is already registered. A suspended user is told why they cannot log in. After login, each user goes to the portal for their role. Administrator accounts are never created through public sign-up.

Figure 2: Sign up and login screens **\[insert screenshot\]**

### 6.3 Student Dashboard, Search and Filtering

The student dashboard gives quick links to search, saved rooms, viewings, roommate matching and recent activity. The search page has a filter sidebar on laptops (a drawer on phones) with chips for neighbourhood, budget, distance, room type, layout, facilities (water, electricity, private bathroom, security), number of rooms and availability. The result count updates as filters change, applied filters appear as removable chips, and results can be sorted by recommended, price or distance and shown as a grid or list. When nothing matches, one-tap suggestions such as "Increase budget (+30,000)" or "Expand distance (+1 km)" change the results immediately. Each card shows the rent per month, distance from UR-CST, an availability badge, the room type, facilities, a save heart, a Listen button and a Compare toggle.

Figure 3: Student dashboard and search results **\[insert screenshot\]**

### 6.4 Property Details, Saving and Comparing

A property page has "On this page" shortcuts (Photos, Price & availability, Facilities, About, Location, Landlord), a photo gallery with fullscreen view, and a price panel that shows the availability badge and the "Approved by admin" badge separately, with a note that approval does not confirm today's availability. The Location section names the village, cell, sector and district and shows a map with the house, the campus gate and the walking route, with the walking time and "Get directions". The landlord card shows only the contact methods the landlord turned on, and the page offers Save, Add to compare, Contact landlord, Book a viewing, reviews and "Report this listing". The Compare page shows 2 to 4 properties side by side.

Figure 4: Property details page **\[insert screenshot\]**

### 6.5 Landlord Dashboard

After logging in, the landlord sees a welcome panel and four summary cards: Total properties (3, including drafts), Available (3), Occupied (0) and New inquiries (1, waiting for a reply). "Recent inquiries" lists the latest student messages, and "Needs your attention" points to the one inquiry that still needs a reply. The side menu gives access to My Properties, Add Property, Student Inquiries, Viewings, Reviews, Performance, Identity check, Notifications and Account & Settings, with badges for unread items.

&#91;image: Landlord dashboard\]

Figure 5: Landlord dashboard

### 6.6 Property Management

"My Properties" lets landlords manage all their listings in one place. Tabs filter by All Properties, Available, Occupied and Pending Review, each with a count. Landlords can also search by name or location, filter by availability and listing status, and sort by most recently updated. Each card shows the photo, the review status (here "Approved"), the property name, the neighbourhood, the distance to campus and the room type, for example "Kiyovu Garden, Nyarugenge, 0.8 km, Single room". On an approved listing the edit wizard's last button reads "Publish changes", and the changes are visible to students straight away.

&#91;image: Landlord My Properties page\]

Figure 6: Landlord property list with status tabs and filters

### 6.7 Account and Preferences

The Account & preferences page groups personal information, email notifications, contact methods, password, and display and language settings. The phone number field is labelled "shown to students", so landlords know exactly what is public. Email notifications can be turned on for new messages and listing decisions. Administrators have the same page under "My account" in the Admin Portal.

&#91;image: Account and preferences page\]

Figure 7: Account and preferences page

### 6.8 Administrative Dashboard

The Admin Portal opens on a dashboard of five cards: Pending reviews (0), Open reports (2), Property listings (3), Student accounts (8) and Landlords (1). "Needs your attention" lists the open reports oldest first, for example a report of misleading property images on "Kimisagara Two rooms House". "Recent activity" shows the latest actions, such as an administrator approving Kiyovu Garden after the landlord submitted it. "Quick find" (Ctrl K) lets admins jump to any user or listing.

&#91;image: Administrator dashboard\]

Figure 8: Administrator dashboard

### 6.9 Listing Review

The Listing review page enforces the rule that every new listing is checked before students can see it. Tabs separate Pending, Changes requested, Approved, Rejected and Removed listings. Each listing opens a detail page with a four-point checklist (realistic rent, at least 3 photos, inside the pilot area, a description that explains what is included). Every decision asks for confirmation, and requesting changes, rejecting or removing needs a note that the landlord sees. When nothing is waiting, a clear empty state explains that new submissions will appear here.

&#91;image: Admin listing review queue\]

Figure 9: Admin listing review queue

### 6.10 Viewings and Roommate Matching

On the landlord's **Viewings** page, four summary cards show viewings that need an answer, upcoming and past viewings, and free times set. Landlords can switch between a list, a calendar and their free times, and each viewing card shows the date, the student, the status and the actions (confirm, propose another time, cancel, mark completed). Students see the same cards under **My viewings**.

On **Find a roommate**, a student fills in a short profile (introduction, budget, preferred area, move-in date, how they want to share, and five lifestyle questions). Other students with a profile see it under Matches, sorted by a compatibility score out of 100 with the reasons shown. A request must be accepted before the two students can message each other, and any profile can be reported.

Figure 10: Landlord viewings page and roommate matches **\[insert screenshot\]**

### 6.11 Accessibility Features

Accessibility tools are on every page, including the public homepage, so users do not have to log in to find them. Display settings are saved in the browser and survive a reload.

| Feature | What it does | Who it helps |
| --- | --- | --- |
| Dark mode | Switches to a dark colour scheme | Users with light sensitivity; night use |
| High contrast | Stronger colours and borders, in light or dark mode | Users with low vision |
| Text size (Aa) | Small, normal, large (112.5%) or extra large (125%) across the site | Users with low vision |
| Font and line spacing | Five fonts, including Atkinson Hyperlegible and Lexend, and relaxed line spacing | Users with dyslexia or reading difficulty |
| Highlight | A thick yellow outline on the control under focus or the pointer | Users who lose track of where they are |
| Listen (read-aloud) | Reads the whole page block by block, highlighting the current block, or a spoken summary of one property card; speed can be changed | Users with low vision or reading difficulty |
| Language switch | English, Kinyarwanda and French, including error messages and notifications | Users more comfortable in Kinyarwanda or French |
| Clear labels and badges | Plain words ("Waiting for your reply"), status always shown with an icon and a word, unread counts | All users, especially first-time users |
| Keyboard access | Every control reachable by keyboard with a visible focus ring; Esc closes dialogs; Quick find with Ctrl K | Keyboard and screen-reader users |
| Reduced motion | Animations are turned down when the device asks for it | Users with motion sensitivity |

Automated accessibility checks with axe-core run in the end-to-end tests on the student, landlord and admin pages, in English, Kinyarwanda and French, with a target of zero serious or critical issues. These scans found and fixed problems such as buttons whose screen-reader name did not match their visible text, and links that lacked contrast in dark mode. **\[To add: Lighthouse or WAVE scores if you run them.\]**

### 6.12 Complete List of Supported Features

The table lists every feature the platform supports, grouped by who uses it.

| Area | Features |
| --- | --- |
| Visitors (not signed in) | Homepage with featured rooms; smart search ("Kiyovu single room under 100,000 within 2 km"); search with filters, sorting, grid or list view and an interactive map of listings; property details with photos, map and walking route; save rooms and compare 2 to 4 of them (kept in the browser and added to the account at login); recently viewed rooms and search history; How It Works; For Landlords; Help & support with frequently asked questions and a contact form |
| Accounts | Sign up as a student or landlord; log in with email and password or with Google; "Remember me"; forgotten password reset by email; show or hide the password; phone numbers with a country picker (Rwanda +250 first); Account page for personal information, contact methods, password, email notifications, display and language |
| Students | Student dashboard; saved properties; Compare; Contact landlord by phone (with copy), WhatsApp (with a ready message) or in-app message; My inquiries with replies; book a viewing in the landlord's free times, accept a time the landlord proposes, reschedule or cancel it under My viewings; reviews of properties after a completed viewing, which can be edited or deleted under My reviews; report a listing with a reason and evidence, and follow it under My reports; Find a roommate with a profile, photo, compatibility score, filters, requests, messages, pause and report |
| Landlords | Landlord dashboard; My Properties with tabs, search, filters and sorting; five-step Add/Edit wizard with autosaved drafts (basic information, official village and map pin, rent and facilities, photos, review); preview before submitting; publishing changes to approved listings straight away; available or occupied with Undo; delete with Undo; Student Inquiries with replies; Viewings with list, calendar and free times (confirm, decline, propose another time, cancel, mark the outcome); Reviews of their listings with ratings; Performance (views, saves, inquiries and viewings per listing); Identity check with document upload |
| Administrators | Admin dashboard with counts, "Needs your attention" and recent activity; Listing review with tabs, checklist, approve, request changes, reject and remove; Identity checks with documents, approve and reject; Reports for listings, reviews and roommate profiles, with status history and evidence; review moderation; Users with search, suspend and reactivate; Support messages with replies by email; Settings for the site announcement and support contacts; Analytics; Activity and Audit log; My account; Quick find (Ctrl K) |
| Notifications | Bell with unread count on every page; Notifications page; emails for every notification; email choices by category and an account-wide email switch |
| Feedback and safety | A toast or inline message after every important action; confirmation before destructive or moderation actions; Undo for availability changes and deletions; loading, empty, error and success states on every data view; "Approved by admin" and availability always shown as two separate badges |
| Accessibility and language | Dark mode; high contrast; four text sizes; five fonts; relaxed line spacing; focus highlight; read-aloud for the whole page or one property card; keyboard access with visible focus; reduced motion; English, Kinyarwanda and French |

## 7. Usability Testing and Evaluation

### 7.1 Test Plan

- **Method:** moderated task-based testing with the think-aloud protocol: participants spoke their thoughts while using the platform, and we observed without helping.
- **Participants:** **\[To add: e.g. 5 students, 1–2 landlords, 1 admin role-player\]**. Five users usually reveal most major usability problems.
- **Setting and device:** **\[To add: laptop or phone, location, dates\]**
- **Measures:** task completion (success, with help, failed), time on task, errors, and a satisfaction rating after the test (for example the System Usability Scale, SUS).

### 7.2 Test Tasks

| ID | User | Task |
| --- | --- | --- |
| T1 | Student | Find a single room under a set budget within 2 km of campus |
| T2 | Student | Save two rooms and compare them |
| T3 | Student | Contact a landlord and book a viewing |
| T4 | Student | Report a listing whose photos look misleading |
| T5 | Student | Turn on a larger text size and read-aloud |
| T6 | Landlord | Add a new property with photos and place it on the map |
| T7 | Landlord | Reply to a new student inquiry |
| T8 | Admin | Review a pending listing and approve or request changes |
| T9 | Admin | Open a student report and act on it |

### 7.3 Results

**\[To add: a table with, for each task, the number of participants who succeeded, succeeded with help or failed, and the average time; the average SUS score; the main problems observed and what was changed because of them.\]**

### 7.4 Automated Testing

Alongside testing with users, the system has automated tests that run on every change:

| Test type | Tool | What it covers | Result at the final build |
| --- | --- | --- | --- |
| API tests | Vitest and Supertest | Every endpoint, role and ownership checks, validation and product rules, including viewings, roommate matching, identity checks, reports, reviews and notifications | 314 tests in 23 files, all passing |
| Web tests | Vitest and Testing Library | Components, pages and translations (a test fails when any text has no Kinyarwanda or French translation) | 125 tests in 13 files, all passing |
| Shared tests | Vitest | Validation rules and the roommate compatibility score | 43 tests in 5 files, all passing |
| End-to-end journeys | Playwright | The student, landlord and admin journeys, sign-in, navigation, language, notifications and read-aloud, in a real browser | 10 test files, all journeys passing |
| Accessibility | axe-core with Playwright | Automatic accessibility scan of the main pages in three languages | See Section 6.11 |

Linting (ESLint), formatting (Prettier) and type checking (TypeScript) also pass in all parts of the project.

## 8. Conclusion and Recommendations

### 8.1 Project Summary

The project designed and built a student housing platform for UR-CST using a Human-Centered Design process. Interviews with students and landlords showed that distance, budget, misleading listings and fear of scams were the main problems. The resulting platform answers these with location, budget and distance filters, an official village, map pin and walking route for every listing, admin approval of every new listing, landlord identity checks, viewing booking, roommate matching, student reports and reviews, and accessibility tools and three languages on every page.

### 8.2 Achievement of Objectives

| Objective | Status | Where shown |
| --- | --- | --- |
| 1. Understand current housing search through interviews | **\[Achieved\]** | Chapter 3 |
| 2. Turn findings into requirements, personas and journeys | Achieved | Sections 3.4, 4.1, 4.2 |
| 3. Build a platform with three portals | Achieved | Chapters 5 and 6 |
| 4. Build trust through review, identity checks, reports and reviews | Achieved | Sections 5.6, 6.8, 6.9 |
| 5. Make the platform accessible | Achieved | Section 6.11 |
| 6. Evaluate with users and improve | **\[Achieved / Partly\]** | Chapter 7 |

### 8.3 Project Limitations

- The platform runs locally with demonstration data; a live pilot with real landlords and listings is the next step after deployment.
- The number of interview and test participants was small, so findings may not represent all UR-CST students.
- Testing took place over a short period, so long-term use (a full semester of searching) was not observed.
- The Kinyarwanda translation is a first version and should be checked by a fluent speaker; browsers rarely have a Kinyarwanda voice, so read-aloud may use another voice.
- Notifications are in-app and by email only; there are no push or SMS notifications.
- Maps need a Mapbox key; without one, the place is still given in words.
- The pilot covers UR-CST and the City of Kigali only.

### 8.4 Future Improvements

1. Deploy the platform (web app on Vercel, API on Render or Railway, database on Neon) with HTTPS, and move from demonstration data to real listings.
2. Add mobile money (MoMo) payment for deposits, with clear protection for students.
3. Send SMS notifications for landlords without regular internet access, and push notifications on phones.
4. Link student accounts to university email or registration numbers to confirm they are UR-CST students.
5. Have the Kinyarwanda translation reviewed by fluent speakers.
6. Extend the platform to other University of Rwanda campuses.
7. Run a larger usability study and a full WCAG 2.1 accessibility audit.

### 8.5 Conclusion

Centering the design on what students and landlords told us produced a platform that is simple to use, builds trust, and works for users with different needs. With deployment and a wider pilot, it could become the standard way UR-CST students find housing.

## References

APA 7th edition. These are standard sources for the methods used; check each against your library copy and add the sources your team actually consulted, such as the Pilot Project Description.

- Brooke, J. (1996). SUS: A "quick and dirty" usability scale. In P. W. Jordan, B. Thomas, B. A. Weerdmeester, & I. L. McClelland (Eds.), *Usability evaluation in industry* (pp. 189–194). Taylor & Francis.
- IDEO.org. (2015). *The field guide to human-centered design*. IDEO.org.
- International Organization for Standardization. (2019). *Ergonomics of human-system interaction — Part 210: Human-centred design for interactive systems* (ISO 9241-210:2019).
- National Institute of Statistics of Rwanda. (2012). *Rwanda admin boundaries and villages* \[Data set\]. World Bank Data Catalog. Licensed under CC BY 4.0. https://datacatalog.worldbank.org/search/dataset/0041453
- Nielsen, J. (2000, March 18). *Why you only need to test with 5 users*. Nielsen Norman Group. https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/
- Norman, D. (2013). *The design of everyday things* (Revised and expanded ed.). Basic Books.
- OpenStreetMap contributors. (n.d.). *OpenStreetMap*. https://www.openstreetmap.org/
- Sauro, J. (2011). *A practical guide to the System Usability Scale*. Measuring Usability LLC.
- World Wide Web Consortium. (2018). *Web Content Accessibility Guidelines (WCAG) 2.1*. https://www.w3.org/TR/WCAG21/
- **\[To add: Pilot Project Description; course HCD materials; any sources on student housing in Kigali\]**

## Appendices

### Appendix A: Interview Guide

**Students**

1. How did you find your current accommodation?
2. How long did it take, and how many places did you visit?
3. What matters most when choosing a room (price, distance, safety, privacy, facilities)?
4. Have you ever been misled by a listing, a landlord or a broker? What happened?
5. How do you usually contact landlords, and how quickly do they respond?
6. What would make you trust a housing website?
7. Which device and language do you prefer to use?

**Landlords**

1. How do you currently find student tenants?
2. What is the hardest part of renting to students?
3. How do students usually contact you?
4. Would you agree to an identity check to appear on a trusted platform? Why or why not?
5. What information would you want to show about your property?

### Appendix B: Usability Test Script

1. Welcome the participant, explain the purpose, and get consent.
2. Explain think-aloud: "Please say what you are thinking as you go. We are testing the platform, not you."
3. Give tasks T1–T9 (Section 7.2) one at a time, on cards.
4. Record completion, time and comments for each task.
5. Ask the participant to fill in the SUS questionnaire.
6. Ask: "What did you like most? What was most frustrating? What is missing?"
7. Thank the participant.

### Appendix C: Raw Data

**\[To add: interview notes summary, affinity map photo, SUS responses, task observation sheets.\]**
