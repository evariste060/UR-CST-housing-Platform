# 02 · Data model (Prisma)

Copy this into `apps/api/prisma/schema.prisma` in Phase 1. Adjust only if needed, and record the change here.

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  STUDENT
  LANDLORD
  ADMIN
}

enum AccountStatus {
  ACTIVE
  SUSPENDED
}

enum RoomType {
  SINGLE
  SHARED
  STUDIO
  APARTMENT
}

enum Availability {
  AVAILABLE
  OCCUPIED
}

enum ReviewStatus {
  DRAFT
  PENDING
  APPROVED
  CHANGES_REQUESTED
  REJECTED
  REMOVED
}

enum Bathroom {
  PRIVATE
  SHARED
}

enum InquiryStatus {
  NEW
  HANDLED
}

enum ReportReason {
  WRONG_INFORMATION
  PHOTOS_DONT_MATCH
  NO_LONGER_AVAILABLE
  SUSPICIOUS
}

enum ReportStatus {
  OPEN
  RESOLVED
}

model User {
  id           String        @id @default(cuid())
  email        String        @unique
  passwordHash String
  googleId     String?       @unique // set once the person signs in with Google
  emailNotifications Boolean @default(true) // also email each notification
  fullName     String
  phone        String?
  role         Role
  status       AccountStatus @default(ACTIVE)
  tokenVersion Int           @default(0)
  createdAt    DateTime      @default(now())
  updatedAt    DateTime      @updatedAt

  landlordProfile LandlordProfile?
  properties      Property[]       @relation("LandlordProperties")
  saved           SavedProperty[]
  views           PropertyView[]
  searches        SearchHistory[]
  inquiries       Inquiry[]        @relation("StudentInquiries")
  messages        InquiryMessage[]
  reports         Report[]         @relation("Reporter")
  resolvedReports Report[]         @relation("Resolver")
  reviewed        Property[]       @relation("Reviewer")
  notifications   Notification[]
  activity        ActivityLog[]
  passwordResets  PasswordReset[]
}

model LandlordProfile {
  userId        String  @id
  user          User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  allowPhone    Boolean @default(true)
  allowWhatsapp Boolean @default(true)
  allowInApp    Boolean @default(true)
}

enum AreaLevel {
  PROVINCE
  DISTRICT
  SECTOR
  CELL
  VILLAGE
}

/// Rwanda's official places (NISR codes), loaded by the seed from prisma/data/kigali-areas.json.
model Area {
  code       String    @id // 1, 11, 1101, 110101, 11010102
  level      AreaLevel
  name       String
  parentCode String?
  parent     Area?     @relation("AreaTree", fields: [parentCode], references: [code])
  children   Area[]    @relation("AreaTree")
  lat        Float // middle of the area
  lng        Float
  west       Float
  south      Float
  east       Float
  north      Float
  outline    Json // [[lng, lat], ...] rings, simplified
  distanceKm Decimal   @db.Decimal(4, 1) // middle of the area to campus

  sectorProperties  Property[] @relation("PropertySector")
  villageProperties Property[] @relation("PropertyVillage")

  @@index([parentCode])
}

model Property {
  id            String       @id @default(cuid())
  landlordId    String
  landlord      User         @relation("LandlordProperties", fields: [landlordId], references: [id])
  title         String
  type          RoomType? // empty until the wizard is filled in
  rooms         Int          @default(1)
  description   String
  villageCode   String? // empty until the wizard is submitted
  village       Area?        @relation("PropertyVillage", fields: [villageCode], references: [code])
  sectorCode    String? // copied from the village, for the area filter
  sector        Area?        @relation("PropertySector", fields: [sectorCode], references: [code])
  latitude      Float? // the house, placed by the landlord
  longitude     Float?
  landmark      String
  address       String?
  distanceKm    Decimal?     @db.Decimal(3, 1) // straight line from the house to campus
  rentRwf       Int
  water         Boolean
  electricity   Boolean
  bathroom      Bathroom
  security      Boolean
  selfContained Boolean
  availability  Availability @default(AVAILABLE)
  reviewStatus  ReviewStatus @default(DRAFT)
  reviewNote    String?
  draft         Json? // wizard answers, copied to the columns above on submit
  submittedAt   DateTime?
  reviewedAt    DateTime?
  reviewedById  String?
  reviewedBy    User?        @relation("Reviewer", fields: [reviewedById], references: [id])
  deletedAt     DateTime?
  createdAt     DateTime     @default(now())
  updatedAt     DateTime     @updatedAt

  photos    PropertyPhoto[]
  saves     SavedProperty[]
  views     PropertyView[]
  inquiries Inquiry[]
  reports   Report[]

  @@index([reviewStatus, availability])
  @@index([rentRwf])
  @@index([distanceKm])
  @@index([sectorCode])
}

model PropertyPhoto {
  id         String   @id @default(cuid())
  propertyId String
  property   Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)
  url        String
  position   Int
  isCover    Boolean  @default(false)
  pendingAdd    Boolean @default(false) // hidden from students until submit
  pendingRemove Boolean @default(false) // deleted on submit, Undo clears it
}

model SavedProperty {
  userId     String
  propertyId String
  createdAt  DateTime @default(now())
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  property   Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@id([userId, propertyId])
}

model PropertyView {
  userId     String
  propertyId String
  viewedAt   DateTime @default(now())
  user       User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  property   Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@id([userId, propertyId])
}

model SearchHistory {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  label     String
  filters   Json
  createdAt DateTime @default(now())
}

model Inquiry {
  id         String           @id @default(cuid())
  propertyId String
  property   Property         @relation(fields: [propertyId], references: [id])
  studentId  String
  student    User             @relation("StudentInquiries", fields: [studentId], references: [id])
  status     InquiryStatus    @default(NEW)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt
  messages   InquiryMessage[]
}

model InquiryMessage {
  id        String   @id @default(cuid())
  inquiryId String
  inquiry   Inquiry  @relation(fields: [inquiryId], references: [id], onDelete: Cascade)
  senderId  String
  sender    User     @relation(fields: [senderId], references: [id])
  body      String
  createdAt DateTime @default(now())
}

model Report {
  id             String       @id @default(cuid())
  propertyId     String
  property       Property     @relation(fields: [propertyId], references: [id])
  reporterId     String?
  reporter       User?        @relation("Reporter", fields: [reporterId], references: [id])
  reason         ReportReason
  details        String?
  status         ReportStatus @default(OPEN)
  resolutionNote String?
  resolvedById   String?
  resolvedBy     User?        @relation("Resolver", fields: [resolvedById], references: [id])
  createdAt      DateTime     @default(now())
  resolvedAt     DateTime?
}

enum SupportStatus { NEW IN_PROGRESS RESOLVED }
enum SupportTopic { SEARCH ACCOUNT LISTING PROBLEM }
enum AnnouncementTone { INFO WARNING }

/// A Contact support message. Guests can send one, so the account is optional.
model SupportMessage {
  id        String         @id @default(cuid())
  userId    String?
  user      User?          @relation(fields: [userId], references: [id], onDelete: SetNull)
  name      String
  email     String
  topic     SupportTopic
  message   String
  status    SupportStatus  @default(NEW)
  createdAt DateTime       @default(now())
  updatedAt DateTime       @updatedAt
  replies   SupportReply[]
  @@index([status, createdAt])
}

model SupportReply {
  id        String         @id @default(cuid())
  messageId String
  message   SupportMessage @relation(fields: [messageId], references: [id], onDelete: Cascade)
  adminId   String
  admin     User           @relation(fields: [adminId], references: [id])
  body      String
  createdAt DateTime       @default(now())
}

/// One row (id 1) of platform-wide settings, changed on the admin Settings page.
model PlatformSettings {
  id               Int              @id @default(1)
  supportEmail     String           @default("support@urcst-housing.rw")
  supportPhone     String?
  announcementOn   Boolean          @default(false)
  announcementText String           @default("")
  announcementTone AnnouncementTone @default(INFO)
  updatedAt        DateTime         @updatedAt
  updatedById      String?
  updatedBy        User?            @relation(fields: [updatedById], references: [id], onDelete: SetNull)
}

model Notification { // emailedAt DateTime? and emailAttempts Int @default(0) track the email copy
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  type      String // e.g. INQUIRY_RECEIVED, LISTING_APPROVED, AVAILABILITY_CHANGED
  text      String
  link      String // client route, e.g. /properties/abc
  readAt    DateTime?
  createdAt DateTime  @default(now())

  @@index([userId, readAt])
}

model ActivityLog {
  id         String   @id @default(cuid())
  actorId    String?
  actor      User?    @relation(fields: [actorId], references: [id])
  action     String
  targetType String
  targetId   String
  text       String
  createdAt  DateTime @default(now())
}

model PasswordReset {
  id        String    @id @default(cuid())
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  tokenHash String    @unique
  expiresAt DateTime
  usedAt    DateTime?
}
```

## Notes
- `tokenVersion` is added to the login token. Changing or resetting a password increases it, which ends every other session for that user.
- Enums are written on several lines because Prisma rejects one-line enums. This is a formatting change only.
- `Area` holds the City of Kigali's official places (NISR codes, 2012 census mapping, CC BY 4.0), loaded by the seed from `apps/api/prisma/data/kigali-areas.json`. A code's length gives its level: 1 province, 2 district, 4 sector, 6 cell, 8 village. Places are reference data: nobody edits or removes them in the app.
- `Neighbourhood` holds the sectors an administrator has added as UR-CST neighbourhoods (`sectorCode` → `Area`, `addedAt`). Only these sectors, and the districts that hold them, are offered in the landlord's place picker (`GET /areas`), and submit refuses a village in another sector unless the listing was already there. Migration `20261213090000_neighbourhoods` (with `down.sql`) and the seed start the list with every sector within 5 km of campus plus any sector that already has a listing.
- A submitted listing points at its village and, for the area filter, its sector (the first 4 digits of the village code). `latitude` and `longitude` are the landlord's pin, and `distanceKm` is worked out from it on submit (straight line to the CST gate, one decimal).
- Wizard answers live in `Property.draft`. A new draft has an empty `type`, `villageCode` and `distanceKm`, so it can never appear to students. Submit validates the answers and copies them to the columns, which is why editing an approved listing changes nothing until then. It sets PENDING, except on an approved listing, which stays APPROVED.
- Photo changes wait for submit too. `pendingAdd` photos are hidden from students, `pendingRemove` photos are deleted on submit, and order and cover are kept in `draft.photos`.
- "Deleted" by a landlord = `deletedAt` set (soft delete, so Undo works and reports keep their history).
- The compare list is client-only state (max 4), not stored in the database.
- Display preferences are stored in localStorage on the device, not in the database.
- Students see a property only when `reviewStatus = APPROVED AND deletedAt IS NULL`.
- **Advanced features (migration `20261212090000_advanced_features`).** The full models are in `apps/api/prisma/schema.prisma`, which stays the source of truth; they are summarised here rather than copied.
  - `Property` gains `furnished Boolean?`, `hiddenAt` and `hiddenReason` (admin hide while a report is checked, separate from `reviewStatus` and `availability`).
  - `ViewingAppointment` + `ViewingEvent` (history) + `ViewingSlot` (landlord free times). `activeKey` (student + listing while PENDING, RESCHEDULE_REQUESTED or CONFIRMED) and `confirmedKey` (listing + start time while CONFIRMED) are nullable unique columns, so the database itself refuses duplicates and clashes.
  - `HousingApplication` + `ApplicationEvent` were removed by migration `20261212150000_remove_housing_applications` (students contact the landlord directly). The migration also deletes application notifications and the APPLICATIONS notification setting.
  - `PropertyReview` + `ReviewEvent` (rating, 7 optional category ratings, `basis` VISITOR, or TENANT on reviews written while applications existed, status PUBLISHED, HIDDEN, REMOVED or DELETED), unique per student and listing. `ContentReport` covers reviews and roommate profiles.
  - `RoommateProfile` (budget, move-in, sector, room sharing and lifestyle choices; no sensitive attributes), `RoommateRequest` (`pairKey` unique per pair while active) and `RoommateMessage`.
  - `NotificationPreference` (user + category, `inApp`, `email`). `Notification` gains `category` and `dedupeKey` (unique per user). `RecentSearch` gains `alert`.
  - `LandlordVerification` + `VerificationDocument` + `VerificationEvent`. The ID number is shown to the landlord masked (last 4 digits) and in full only to admins. Documents live in private storage (`apps/api/private`, git-ignored).
  - `Report` gains a new status set (SUBMITTED, UNDER_INVESTIGATION, INFO_REQUIRED, RESOLVED, DISMISSED; old OPEN rows became SUBMITTED via `RENAME VALUE`), renamed and added reasons (`RENAME VALUE` keeps old rows), `ReportEvent` (history, with internal notes) and `ReportAttachment`.
  - `down.sql` next to the migration undoes it for local use.

