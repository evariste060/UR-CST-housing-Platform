import type {
  GoogleAuthInput,
  LandlordRecord,
  LandlordRegister,
  RegisterQuery,
  StudentRecord,
  StudentRegister,
  SystemReport,
  SystemReportParams,
  MyStudies,
  StudiesInput,
  StudentHomeInput,
  GoogleAuthResponse,
  AdminSettings,
  AdminSupportDetail,
  AdminSupportList,
  PlatformSettingsInput,
  PublicSettings,
  SupportStatus,
  AdminListing,
  AdminNeighbourhood,
  AdminListingDetail,
  AdminListingList,
  AdminReport,
  AdminReportList,
  AdminContentReport,
  AdminReviewItem,
  AdminReviewList,
  AdminVerificationFilter,
  AdminVerificationItem,
  AdminVerificationList,
  AuditLogList,
  BookViewingInput,
  ContentReportDecisionInput,
  ContentReportInput,
  HousingAnalytics,
  LandlordAnalytics,
  LandlordReview,
  LandlordVerificationState,
  MyReport,
  MyReview,
  MyRoommateProfile,
  NotificationPreferenceInput,
  NotificationPreferences,
  PropertyReviewsResponse,
  ProposeViewingInput,
  RecentSearch,
  ReportDecisionInput,
  ReportReason,
  ReviewEligibility,
  ReviewInput,
  ReviewItem,
  ReviewModerationInput,
  RoommateBrowseQuery,
  RoommateMatch,
  RoommateMatchList,
  RoommateProfileInput,
  RoommateRequestItem,
  RoommateRequests,
  RoommateThread,
  ViewingItem,
  ViewingList,
  ViewingScope,
  ViewingSlot,
  ViewingStatus,
  AdminSummary,
  AdminUser,
  AdminUserDetail,
  AccountStatus,
  ReportStatusFilter,
  ReviewTab,
  UserRoleFilter,
  FilterCounts,
  ApiErrorBody,
  Availability,
  AvailabilityResult,
  ContactPreferences,
  EmailPreferences,
  InquiryFilter,
  InquiryStatus,
  InquiryThread,
  LandlordPropertyQuery,
  LandlordInquiryList,
  LandlordProperty,
  LandlordPropertyList,
  LandlordSummary,
  ListingForm,
  ListingPatch,
  PhotoArrangement,
  ReplyInput,
  AuthResponse,
  ChangePasswordInput,
  ForgotPasswordInput,
  HistoryResponse,
  AreaDto,
  LocationDto,
  LoginInput,
  MeResponse,
  NotificationList,
  Paginated,
  PropertyDetail,
  PropertySummary,
  RecordSearchInput,
  RegisterInput,
  ReportInput,
  ResetPasswordInput,
  RestoreHistoryInput,
  SavedIdsResponse,
  SearchFilters,
  StudentInquiry,
  StudentInquiryThread,
  SupportMessageInput,
  UnreadCount,
  UpdateProfileInput,
} from '@urcst/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const NETWORK_MESSAGE = 'We could not reach the server. Check your connection and try again.';

async function request<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  keepalive = false,
): Promise<T> {
  const isJson = body !== undefined && !(body instanceof FormData);
  let response: Response;

  try {
    response = await fetch(`/api${path}`, {
      method,
      keepalive,
      headers: isJson ? { 'Content-Type': 'application/json' } : undefined,
      body: isJson ? JSON.stringify(body) : (body as FormData | undefined),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
  }

  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = (data as ApiErrorBody | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'SERVER_ERROR',
      error?.message ?? 'Something went wrong on our side. Please try again.',
      error?.fields,
    );
  }
  return data as T;
}

interface Items<T> {
  items: T[];
}

type QueryValue = string | number | boolean | undefined | null;

/** A query string from the values that are set. */
function qs(values: Record<string, QueryValue>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return params.toString();
}

const id = (value: string) => encodeURIComponent(value);

interface PageList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const api = {
  me: () => request<MeResponse>('/auth/me'),
  login: (input: LoginInput) => request<AuthResponse>('/auth/login', 'POST', input),
  register: (input: RegisterInput) => request<AuthResponse>('/auth/register', 'POST', input),
  googleAuth: (input: GoogleAuthInput) =>
    request<GoogleAuthResponse>('/auth/google', 'POST', input),
  logout: () => request<{ ok: true }>('/auth/logout', 'POST'),
  forgotPassword: (input: ForgotPasswordInput) =>
    request<{ message: string }>('/auth/forgot-password', 'POST', input),
  resetPassword: (input: ResetPasswordInput) =>
    request<{ ok: true }>('/auth/reset-password', 'POST', input),
  updateProfile: (input: UpdateProfileInput) => request<AuthResponse>('/me', 'PATCH', input),
  changePassword: (input: ChangePasswordInput) =>
    request<{ ok: true }>('/me/password', 'POST', input),

  emailPreferences: () => request<EmailPreferences>('/me/email-preferences'),
  saveEmailPreferences: (prefs: EmailPreferences) =>
    request<EmailPreferences>('/me/email-preferences', 'PATCH', prefs),
  contactPreferences: () => request<ContactPreferences>('/me/contact-preferences'),
  saveContactPreferences: (prefs: ContactPreferences) =>
    request<ContactPreferences>('/me/contact-preferences', 'PATCH', prefs),
  landlordSummary: () => request<LandlordSummary>('/landlord/summary'),
  landlordProperties: (query: Omit<LandlordPropertyQuery, 'filter'>) =>
    request<LandlordPropertyList>(
      `/landlord/properties?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}`,
    ),
  listing: (id: string) => request<ListingForm>(`/landlord/properties/${encodeURIComponent(id)}`),
  createListing: (patch: ListingPatch) =>
    request<ListingForm>('/landlord/properties', 'POST', patch),
  updateListing: (id: string, patch: ListingPatch) =>
    request<ListingForm>(`/landlord/properties/${encodeURIComponent(id)}`, 'PATCH', patch),
  /** For the moment the page closes: the browser finishes this after the page has gone. */
  saveListingOnLeave: (id: string, patch: ListingPatch) =>
    request<ListingForm>(`/landlord/properties/${encodeURIComponent(id)}`, 'PATCH', patch, true),
  addPhotos(id: string, files: File[]) {
    const form = new FormData();
    for (const file of files) form.append('photos', file);
    return request<ListingForm>(
      `/landlord/properties/${encodeURIComponent(id)}/photos`,
      'POST',
      form,
    );
  },
  arrangePhotos: (id: string, arrangement: PhotoArrangement) =>
    request<ListingForm>(
      `/landlord/properties/${encodeURIComponent(id)}/photos`,
      'PATCH',
      arrangement,
    ),
  removePhoto: (id: string, photoId: string) =>
    request<ListingForm>(
      `/landlord/properties/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`,
      'DELETE',
    ),
  restorePhoto: (id: string, photoId: string) =>
    request<ListingForm>(
      `/landlord/properties/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}/restore`,
      'POST',
    ),
  submitListing: (id: string) =>
    request<LandlordProperty>(`/landlord/properties/${encodeURIComponent(id)}/submit`, 'POST'),
  setAvailability: (id: string, availability: Availability) =>
    request<AvailabilityResult>(
      `/landlord/properties/${encodeURIComponent(id)}/availability`,
      'PATCH',
      { availability },
    ),
  deleteListing: (id: string) =>
    request<{ ok: true }>(`/landlord/properties/${encodeURIComponent(id)}`, 'DELETE'),
  restoreListing: (id: string) =>
    request<{ ok: true }>(`/landlord/properties/${encodeURIComponent(id)}/restore`, 'POST'),
  landlordInquiries: (status: InquiryFilter, page: number, pageSize: number, q: string) =>
    request<LandlordInquiryList>(
      `/landlord/inquiries?${new URLSearchParams({ status, page: String(page), pageSize: String(pageSize), q })}`,
    ),
  landlordInquiry: (id: string) =>
    request<InquiryThread>(`/landlord/inquiries/${encodeURIComponent(id)}`),
  replyToInquiry: (id: string, input: ReplyInput) =>
    request<InquiryThread>(`/landlord/inquiries/${encodeURIComponent(id)}/messages`, 'POST', input),
  setInquiryStatus: (id: string, status: InquiryStatus) =>
    request<InquiryThread>(`/landlord/inquiries/${encodeURIComponent(id)}`, 'PATCH', { status }),
  properties: (query: URLSearchParams) =>
    request<Paginated<PropertySummary>>(`/properties?${query}`),
  featured: () => request<Items<PropertySummary>>('/properties/featured'),
  property: (id: string) => request<PropertyDetail>(`/properties/${encodeURIComponent(id)}`),
  reportProperty: (id: string, input: ReportInput) =>
    request<{ ok: true; id: string; tracked: boolean }>(
      `/properties/${encodeURIComponent(id)}/reports`,
      'POST',
      input,
    ),
  sendInquiry: (id: string, message: string) =>
    request<{ id: string }>(`/properties/${encodeURIComponent(id)}/inquiries`, 'POST', {
      message,
    }),
  filterCounts: (query: URLSearchParams) => request<FilterCounts>(`/properties/counts?${query}`),
  locations: () => request<Items<LocationDto>>('/locations'),
  /** The places inside one place, or the provinces. No place has more than 50 inside it. */
  areas: (parent?: string, scope: 'neighbourhoods' | 'all' = 'neighbourhoods') =>
    request<Paginated<AreaDto>>(
      `/areas?${new URLSearchParams({ ...(parent && { parent }), scope, pageSize: '50' })}`,
    ),
  areaPath: (code: string) => request<Items<AreaDto>>(`/areas/${encodeURIComponent(code)}/path`),
  parseSearch: (text: string) =>
    request<{ filters: SearchFilters }>('/search/parse', 'POST', { text }),

  saved: () => request<Paginated<PropertySummary>>('/me/saved?pageSize=50'),
  savedIds: () => request<SavedIdsResponse>('/me/saved/ids'),
  save: (id: string) => request<{ ok: true }>(`/me/saved/${encodeURIComponent(id)}`, 'POST'),
  unsave: (id: string) => request<{ ok: true }>(`/me/saved/${encodeURIComponent(id)}`, 'DELETE'),
  mergeSaved: (propertyIds: string[]) =>
    request<{ merged: number }>('/me/saved/merge', 'POST', { propertyIds }),
  history: () => request<HistoryResponse>('/me/history'),
  clearHistory: () => request<{ ok: true }>('/me/history', 'DELETE'),
  restoreHistory: (input: RestoreHistoryInput) =>
    request<{ ok: true }>('/me/history/restore', 'POST', input),
  recordSearch: (input: RecordSearchInput) => request<RecentSearch>('/me/searches', 'POST', input),
  searchAlerts: () => request<Items<RecentSearch>>('/me/alerts'),
  setSearchAlert: (searchId: string, alert: boolean) =>
    request<{ ok: true; alert: boolean }>(`/me/searches/${id(searchId)}/alert`, 'POST', { alert }),
  inquiries: () => request<Paginated<StudentInquiry>>('/me/inquiries?pageSize=50'),
  inquiry: (id: string) => request<StudentInquiryThread>(`/me/inquiries/${encodeURIComponent(id)}`),
  sendInquiryMessage: (id: string, input: ReplyInput) =>
    request<StudentInquiryThread>(
      `/me/inquiries/${encodeURIComponent(id)}/messages`,
      'POST',
      input,
    ),

  notifications: (page: number, pageSize: number) =>
    request<NotificationList>(`/notifications?page=${page}&pageSize=${pageSize}`),
  readNotification: (id: string) =>
    request<UnreadCount>(`/notifications/${encodeURIComponent(id)}/read`, 'POST'),
  readAllNotifications: () => request<UnreadCount>('/notifications/read-all', 'POST'),
  contactSupport: (input: SupportMessageInput) => request<{ ok: true }>('/support', 'POST', input),

  adminSummary: () => request<AdminSummary>('/admin/summary'),
  adminListings: (status: ReviewTab, page: number, pageSize: number) =>
    request<AdminListingList>(`/admin/listings?status=${status}&page=${page}&pageSize=${pageSize}`),
  adminListing: (id: string) =>
    request<AdminListingDetail>(`/admin/listings/${encodeURIComponent(id)}`),
  approveListing: (id: string) =>
    request<AdminListing>(`/admin/listings/${encodeURIComponent(id)}/approve`, 'POST'),
  requestChanges: (id: string, note: string) =>
    request<AdminListing>(`/admin/listings/${encodeURIComponent(id)}/request-changes`, 'POST', {
      note,
    }),
  rejectListing: (id: string, note: string) =>
    request<AdminListing>(`/admin/listings/${encodeURIComponent(id)}/reject`, 'POST', { note }),
  removeListing: (id: string, note: string, reportId?: string) =>
    request<AdminListing>(`/admin/listings/${encodeURIComponent(id)}/remove`, 'POST', {
      note,
      reportId,
    }),
  adminUsers: (role: UserRoleFilter, q: string, page: number, pageSize: number) =>
    request<Paginated<AdminUser>>(
      `/admin/users?${new URLSearchParams({ role, q, page: String(page), pageSize: String(pageSize) })}`,
    ),
  adminUser: (id: string) => request<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`),
  setUserStatus: (id: string, status: AccountStatus) =>
    request<AdminUser>(`/admin/users/${encodeURIComponent(id)}/status`, 'PATCH', { status }),
  adminReports: (
    status: ReportStatusFilter,
    reason: ReportReason | 'all',
    page: number,
    pageSize: number,
  ) => request<AdminReportList>(`/admin/reports?${qs({ status, reason, page, pageSize })}`),
  adminReport: (reportId: string) => request<AdminReport>(`/admin/reports/${id(reportId)}`),
  decideReport: (reportId: string, input: ReportDecisionInput) =>
    request<AdminReport>(`/admin/reports/${id(reportId)}/decision`, 'POST', input),
  addReportNote: (reportId: string, note: string) =>
    request<AdminReport>(`/admin/reports/${id(reportId)}/notes`, 'POST', { note }),
  reportAttachmentUrl: (reportId: string, attachmentId: string) =>
    `/api/admin/reports/${id(reportId)}/attachments/${id(attachmentId)}`,
  hideListing: (listingId: string, note: string, reportId?: string) =>
    request<{ ok: true }>(`/admin/listings/${id(listingId)}/hide`, 'POST', { note, reportId }),
  unhideListing: (listingId: string) =>
    request<{ ok: true }>(`/admin/listings/${id(listingId)}/unhide`, 'POST'),
  adminContentReports: (
    status: 'OPEN' | 'RESOLVED' | 'DISMISSED',
    kind: 'all' | 'profile' | 'review',
    page: number,
    pageSize: number,
  ) =>
    request<PageList<AdminContentReport>>(
      `/admin/content-reports?${qs({ status, kind, page, pageSize })}`,
    ),
  decideContentReport: (reportId: string, input: ContentReportDecisionInput) =>
    request<AdminContentReport>(`/admin/content-reports/${id(reportId)}/decision`, 'POST', input),
  adminSupport: (status: SupportStatus, q: string, page: number, pageSize: number) =>
    request<AdminSupportList>(
      `/admin/support?${new URLSearchParams({ status, q, page: String(page), pageSize: String(pageSize) })}`,
    ),
  adminSupportMessage: (id: string) =>
    request<AdminSupportDetail>(`/admin/support/${encodeURIComponent(id)}`),
  replySupport: (id: string, message: string) =>
    request<AdminSupportDetail>(`/admin/support/${encodeURIComponent(id)}/replies`, 'POST', {
      message,
    }),
  setSupportStatus: (id: string, status: SupportStatus) =>
    request<AdminSupportDetail>(`/admin/support/${encodeURIComponent(id)}`, 'PATCH', { status }),
  adminSettings: () => request<AdminSettings>('/admin/settings'),
  adminNeighbourhoods: () => request<Items<AdminNeighbourhood>>('/admin/neighbourhoods'),
  addNeighbourhood: (sectorCode: string) =>
    request<AdminNeighbourhood>('/admin/neighbourhoods', 'POST', { sectorCode }),
  removeNeighbourhood: (sectorCode: string) =>
    request<AdminNeighbourhood>(`/admin/neighbourhoods/${id(sectorCode)}`, 'DELETE'),
  saveSettings: (input: PlatformSettingsInput) =>
    request<AdminSettings>('/admin/settings', 'PUT', input),
  settings: () => request<PublicSettings>('/settings'),

  notificationPreferences: () => request<NotificationPreferences>('/notifications/preferences'),
  saveNotificationPreference: (input: NotificationPreferenceInput) =>
    request<NotificationPreferences>('/notifications/preferences', 'PATCH', input),

  myReports: (page: number, pageSize: number) =>
    request<PageList<MyReport>>(`/me/reports?${qs({ page, pageSize })}`),
  replyToReport: (reportId: string, message: string) =>
    request<MyReport>(`/me/reports/${id(reportId)}/reply`, 'POST', { message }),
  addReportEvidence(reportId: string, files: File[]) {
    const form = new FormData();
    for (const file of files) form.append('evidence', file);
    return request<MyReport>(`/me/reports/${id(reportId)}/evidence`, 'POST', form);
  },

  viewingSlots: (propertyId: string) =>
    request<Items<ViewingSlot>>(`/properties/${id(propertyId)}/viewing-slots`),
  bookViewing: (propertyId: string, input: BookViewingInput) =>
    request<ViewingItem>(`/properties/${id(propertyId)}/viewings`, 'POST', input),
  myViewings: (scope: ViewingScope, page: number, pageSize: number) =>
    request<ViewingList>(`/me/viewings?${qs({ scope, page, pageSize })}`),
  cancelViewing: (viewingId: string, note?: string) =>
    request<ViewingItem>(`/me/viewings/${id(viewingId)}/cancel`, 'POST', { note }),
  rescheduleViewing: (viewingId: string, input: ProposeViewingInput) =>
    request<ViewingItem>(`/me/viewings/${id(viewingId)}/reschedule`, 'POST', input),
  acceptViewingProposal: (viewingId: string) =>
    request<ViewingItem>(`/me/viewings/${id(viewingId)}/accept-proposal`, 'POST'),
  landlordViewings: (scope: ViewingScope, page: number, pageSize: number) =>
    request<ViewingList>(`/landlord/viewings?${qs({ scope, page, pageSize })}`),
  landlordCalendar: (from: string) =>
    request<Items<ViewingItem>>(`/landlord/viewings/calendar?${qs({ from })}`),
  landlordSlots: () => request<Items<ViewingSlot>>('/landlord/viewings/slots'),
  addSlots: (date: string, times: string[]) =>
    request<{ added: number }>('/landlord/viewings/slots', 'POST', { date, times }),
  removeSlot: (slotId: string) =>
    request<{ ok: true }>(`/landlord/viewings/slots/${id(slotId)}`, 'DELETE'),
  confirmViewing: (viewingId: string) =>
    request<ViewingItem>(`/landlord/viewings/${id(viewingId)}/confirm`, 'POST'),
  rejectViewing: (viewingId: string, note?: string) =>
    request<ViewingItem>(`/landlord/viewings/${id(viewingId)}/reject`, 'POST', { note }),
  proposeViewing: (viewingId: string, input: ProposeViewingInput) =>
    request<ViewingItem>(`/landlord/viewings/${id(viewingId)}/propose`, 'POST', input),
  landlordCancelViewing: (viewingId: string, note?: string) =>
    request<ViewingItem>(`/landlord/viewings/${id(viewingId)}/cancel`, 'POST', { note }),
  viewingOutcome: (viewingId: string, outcome: 'COMPLETED' | 'NO_SHOW') =>
    request<ViewingItem>(`/landlord/viewings/${id(viewingId)}/outcome`, 'POST', { outcome }),
  adminViewings: (status: ViewingStatus | 'all', page: number, pageSize: number) =>
    request<PageList<ViewingItem> & { counts: Record<string, number> }>(
      `/admin/viewings?${qs({ status, page, pageSize })}`,
    ),

  propertyReviews: (propertyId: string, sort: string, page: number, pageSize: number) =>
    request<PropertyReviewsResponse>(
      `/properties/${id(propertyId)}/reviews?${qs({ sort, page, pageSize })}`,
    ),
  reviewEligibility: (propertyId: string) =>
    request<ReviewEligibility>(`/properties/${id(propertyId)}/reviews/eligibility`),
  writeReview: (propertyId: string, input: ReviewInput) =>
    request<ReviewItem>(`/properties/${id(propertyId)}/reviews`, 'POST', input),
  editReview: (reviewId: string, input: ReviewInput) =>
    request<MyReview>(`/me/reviews/${id(reviewId)}`, 'PUT', input),
  deleteReview: (reviewId: string) =>
    request<{ ok: true }>(`/me/reviews/${id(reviewId)}`, 'DELETE'),
  myReviews: (page: number, pageSize: number) =>
    request<PageList<MyReview>>(`/me/reviews?${qs({ page, pageSize })}`),
  reportReview: (reviewId: string, input: ContentReportInput) =>
    request<{ ok: true }>(`/reviews/${id(reviewId)}/report`, 'POST', input),
  landlordReviews: (page: number, pageSize: number) =>
    request<PageList<LandlordReview> & { average: number | null }>(
      `/landlord/reviews?${qs({ page, pageSize })}`,
    ),
  adminReviews: (status: string, page: number, pageSize: number) =>
    request<AdminReviewList>(`/admin/reviews?${qs({ status, page, pageSize })}`),
  moderateReview: (reviewId: string, input: ReviewModerationInput) =>
    request<AdminReviewItem>(`/admin/reviews/${id(reviewId)}/moderate`, 'POST', input),

  roommateProfile: () => request<MyRoommateProfile | null>('/roommates/profile'),
  saveRoommateProfile: (input: RoommateProfileInput) =>
    request<MyRoommateProfile>('/roommates/profile', 'PUT', input),
  setRoommateStatus: (status: 'ACTIVE' | 'PAUSED') =>
    request<MyRoommateProfile>('/roommates/profile/status', 'PATCH', { status }),
  roommatePhoto(file: File) {
    const form = new FormData();
    form.append('photos', file);
    return request<MyRoommateProfile>('/roommates/profile/photo', 'POST', form);
  },
  removeRoommatePhoto: () => request<MyRoommateProfile>('/roommates/profile/photo', 'DELETE'),
  roommateMatches: (query: Partial<RoommateBrowseQuery>) =>
    request<RoommateMatchList>(`/roommates/matches?${qs(query)}`),
  roommate: (userId: string) => request<RoommateMatch>(`/roommates/profiles/${id(userId)}`),
  reportRoommate: (userId: string, input: ContentReportInput) =>
    request<{ ok: true }>(`/roommates/profiles/${id(userId)}/report`, 'POST', input),
  requestRoommate: (userId: string, message?: string) =>
    request<RoommateRequestItem>(`/roommates/profiles/${id(userId)}/request`, 'POST', { message }),
  roommateRequests: () => request<RoommateRequests>('/roommates/requests'),
  respondRoommate: (requestId: string, accept: boolean) =>
    request<RoommateRequestItem>(`/roommates/requests/${id(requestId)}/respond`, 'POST', {
      accept,
    }),
  cancelRoommateRequest: (requestId: string) =>
    request<{ ok: true }>(`/roommates/requests/${id(requestId)}/cancel`, 'POST'),
  endRoommateConnection: (requestId: string) =>
    request<{ ok: true }>(`/roommates/requests/${id(requestId)}/end`, 'POST'),
  roommateThread: (requestId: string) =>
    request<RoommateThread>(`/roommates/requests/${id(requestId)}/messages`),
  sendRoommateMessage: (requestId: string, body: string) =>
    request<RoommateThread>(`/roommates/requests/${id(requestId)}/messages`, 'POST', { body }),

  verification: () => request<LandlordVerificationState>('/landlord/verification'),
  submitVerification: (form: FormData) =>
    request<LandlordVerificationState>('/landlord/verification', 'POST', form),
  verificationDocumentUrl: (documentId: string) =>
    `/api/landlord/verification/documents/${id(documentId)}`,
  adminVerifications: (status: AdminVerificationFilter, page: number, pageSize: number) =>
    request<AdminVerificationList>(`/admin/verifications?${qs({ status, page, pageSize })}`),
  decideVerification: (requestId: string, input: { decision: string; note?: string }) =>
    request<AdminVerificationItem>(`/admin/verifications/${id(requestId)}/decision`, 'POST', input),
  adminDocumentUrl: (requestId: string, documentId: string) =>
    `/api/admin/verifications/${id(requestId)}/documents/${id(documentId)}`,

  adminAnalytics: () => request<HousingAnalytics>('/admin/analytics'),
  systemReport: (params: SystemReportParams) =>
    request<SystemReport>(`/admin/system-report?${new URLSearchParams(params)}`),
  /** A link that downloads the report as a PDF. */
  systemReportPdf: (params: SystemReportParams) =>
    `/api/admin/system-report/export.pdf?${new URLSearchParams(params)}`,
  myStudies: () => request<MyStudies>('/me/studies'),
  saveStudies: (input: StudiesInput) => request<MyStudies>('/me/studies', 'PUT', input),
  saveHome: (academicYear: string, input: StudentHomeInput) =>
    request<MyStudies>(`/me/studies/homes/${id(academicYear)}`, 'PUT', input),
  removeHome: (academicYear: string) =>
    request<MyStudies>(`/me/studies/homes/${id(academicYear)}`, 'DELETE'),
  studentRegister: ({ q, status, page, pageSize }: RegisterQuery) =>
    request<StudentRegister>(
      `/admin/system-report/students?${new URLSearchParams({ q, status, page: String(page), pageSize: String(pageSize) })}`,
    ),
  landlordRegister: ({ q, status, page, pageSize }: RegisterQuery) =>
    request<LandlordRegister>(
      `/admin/system-report/landlords?${new URLSearchParams({ q, status, page: String(page), pageSize: String(pageSize) })}`,
    ),
  studentRecord: (studentId: string) =>
    request<StudentRecord>(`/admin/system-report/students/${id(studentId)}`),
  landlordRecord: (landlordId: string) =>
    request<LandlordRecord>(`/admin/system-report/landlords/${id(landlordId)}`),
  auditLog: (target: string, q: string, page: number, pageSize: number) =>
    request<AuditLogList>(`/admin/audit-log?${qs({ target, q, page, pageSize })}`),
  landlordAnalytics: () => request<LandlordAnalytics>('/landlord/analytics'),
};
