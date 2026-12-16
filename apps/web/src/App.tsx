import { Link, Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireLogin, RequireRole } from './auth/RequireRole';
import { AppLayout } from './components/AppLayout';
import { PrivacyPage } from './pages/PrivacyPage';
import { Icon } from './components/Icon';
import { AdminDashboardPage } from './pages/admin/DashboardPage';
import { AdminListingDetailPage } from './pages/admin/ListingDetailPage';
import { AdminReportsPage } from './pages/admin/ReportsPage';
import { AdminReviewPage } from './pages/admin/ReviewPage';
import { AdminSettingsPage } from './pages/admin/SettingsPage';
import { NeighbourhoodsPage } from './pages/admin/NeighbourhoodsPage';
import { AdminSupportDetailPage } from './pages/admin/SupportDetailPage';
import { AdminSupportPage } from './pages/admin/SupportPage';
import { AdminUsersPage } from './pages/admin/UsersPage';
import { AdminActivityPage } from './pages/admin/ActivityPage';
import { AdminAnalyticsPage } from './pages/admin/AnalyticsPage';
import { AdminPlatformReportPage } from './pages/admin/PlatformReportPage';
import { AdminAuditLogPage } from './pages/admin/AuditLogPage';
import { AdminReviewsPage } from './pages/admin/ReviewsPage';
import { AdminVerificationsPage } from './pages/admin/VerificationsPage';
import { LandlordAnalyticsPage } from './pages/landlord/AnalyticsPage';
import { LandlordReviewsPage } from './pages/landlord/ReviewsPage';
import { LandlordVerificationPage } from './pages/landlord/VerificationPage';
import { LandlordViewingsPage } from './pages/landlord/ViewingsPage';
import { MyReportsPage } from './pages/MyReportsPage';
import { StudiesPage } from './pages/student/StudiesPage';
import { MyReviewsPage } from './pages/student/MyReviewsPage';
import { RoommatesPage } from './pages/student/RoommatesPage';
import { StudentViewingsPage } from './pages/student/ViewingsPage';
import { HelpPage } from './pages/HelpPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { StatesPage } from './pages/StatesPage';
import { AccountPage } from './pages/AccountPage';
import { ComparePage } from './pages/ComparePage';
import { ContactPage } from './pages/ContactPage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HistoryPage } from './pages/HistoryPage';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/landlord/DashboardPage';
import { InquiriesPage } from './pages/landlord/InquiriesPage';
import { PreviewPage } from './pages/landlord/PreviewPage';
import { PropertiesPage } from './pages/landlord/PropertiesPage';
import { SubmittedPage } from './pages/landlord/SubmittedPage';
import { WizardPage } from './pages/landlord/WizardPage';
import { LoginPage } from './pages/LoginPage';
import { PropertyPage } from './pages/PropertyPage';
import { RegisterPage } from './pages/RegisterPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { SavedPage } from './pages/SavedPage';
import { SearchPage } from './pages/SearchPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { StudentInquiriesPage } from './pages/StudentInquiriesPage';
import { buttonClass } from './components/Button';
import { t } from './i18n';

function NotFoundPage() {
  return (
    <main className="page" id="main">
      <div className="state error">
        <span className="state-ic">
          <Icon name="alert" />
        </span>
        <h1 className="state-title">{t('Page not found')}</h1>
        <p>{t('This page does not exist. Check the address or go back to the home page.')}</p>
        <Link className={buttonClass()} to="/">
          {t('Go to home')}
        </Link>
      </div>
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/how-it-works" element={<LandingPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/properties/:id" element={<PropertyPage />} />
        <Route path="/properties/:id/contact" element={<ContactPage />} />
        <Route path="/saved" element={<SavedPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/design-system" element={<DesignSystemPage />} />
        <Route path="/states" element={<StatesPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route element={<RequireLogin />}>
          <Route path="/my-reports" element={<MyReportsPage />} />
        </Route>

        <Route element={<GuestOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route element={<RequireRole allow="STUDENT" />}>
          <Route path="/student" element={<StudentDashboardPage />} />
          <Route path="/student/inquiries" element={<StudentInquiriesPage />} />
          <Route path="/student/viewings" element={<StudentViewingsPage />} />
          <Route path="/student/roommates" element={<RoommatesPage />} />
          <Route path="/student/reviews" element={<MyReviewsPage />} />
          <Route path="/student/studies" element={<StudiesPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireRole allow="LANDLORD" />}>
          <Route path="/landlord" element={<DashboardPage />} />
          <Route path="/landlord/properties" element={<PropertiesPage />} />
          <Route path="/landlord/properties/new" element={<WizardPage key="new" />} />
          <Route path="/landlord/properties/:id/edit" element={<WizardPage key="edit" />} />
          <Route path="/landlord/properties/:id/preview" element={<PreviewPage />} />
          <Route path="/landlord/properties/:id/submitted" element={<SubmittedPage />} />
          <Route path="/landlord/inquiries" element={<InquiriesPage />} />
          <Route path="/landlord/viewings" element={<LandlordViewingsPage />} />
          <Route path="/landlord/verification" element={<LandlordVerificationPage />} />
          <Route path="/landlord/reviews" element={<LandlordReviewsPage />} />
          <Route path="/landlord/analytics" element={<LandlordAnalyticsPage />} />
          <Route path="/landlord/account" element={<AccountPage />} />
        </Route>
        <Route element={<RequireRole allow="ADMIN" />}>
          <Route path="/admin" element={<AdminDashboardPage />} />
          <Route path="/admin/review" element={<AdminReviewPage />} />
          <Route path="/admin/review/:id" element={<AdminListingDetailPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/support" element={<AdminSupportPage />} />
          <Route path="/admin/verifications" element={<AdminVerificationsPage />} />
          <Route path="/admin/reviews" element={<AdminReviewsPage />} />
          <Route path="/admin/activity" element={<AdminActivityPage />} />
          <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="/admin/platform-report" element={<AdminPlatformReportPage />} />
          <Route path="/admin/audit-log" element={<AdminAuditLogPage />} />
          <Route path="/admin/support/:id" element={<AdminSupportDetailPage />} />
          <Route path="/admin/neighbourhoods" element={<NeighbourhoodsPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/account" element={<AccountPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
