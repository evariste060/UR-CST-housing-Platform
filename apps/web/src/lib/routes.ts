import type { Role } from '@urcst/shared';
import type { IconName } from '../components/Icon';

export interface Crumb {
  label: string;
  to?: string;
}

const HOME: Crumb = { label: 'Home', to: '/' };
const LANDLORD: Crumb = { label: 'Landlord workspace', to: '/landlord' };
const ADMIN: Crumb = { label: 'Admin workspace', to: '/admin' };
const PROPERTIES: Crumb = { label: 'My properties', to: '/landlord/properties' };

function workspaceRoot(role: Role | undefined): Crumb {
  if (role === 'LANDLORD') return LANDLORD;
  if (role === 'ADMIN') return ADMIN;
  return HOME;
}

const STATIC_TRAILS: Record<string, Crumb[]> = {
  '/': [{ label: 'Home' }],
  '/how-it-works': [HOME, { label: 'How it works' }],
  '/login': [HOME, { label: 'Log in' }],
  '/register': [HOME, { label: 'Create account' }],
  '/forgot-password': [HOME, { label: 'Log in', to: '/login' }, { label: 'Forgot password' }],
  '/reset-password': [HOME, { label: 'Log in', to: '/login' }, { label: 'New password' }],
  '/search': [HOME, { label: 'Find Housing' }],
  '/saved': [HOME, { label: 'Saved properties' }],
  '/compare': [HOME, { label: 'Find Housing', to: '/search' }, { label: 'Compare' }],
  '/history': [HOME, { label: 'Recently viewed' }],
  '/student': [HOME, { label: 'My dashboard' }],
  '/student/inquiries': [
    HOME,
    { label: 'My dashboard', to: '/student' },
    { label: 'My inquiries' },
  ],
  '/account': [HOME, { label: 'My dashboard', to: '/student' }, { label: 'Account & preferences' }],
  '/student/viewings': [HOME, { label: 'My dashboard', to: '/student' }, { label: 'My viewings' }],
  '/student/roommates': [
    HOME,
    { label: 'My dashboard', to: '/student' },
    { label: 'Find a roommate' },
  ],
  '/student/reviews': [HOME, { label: 'My dashboard', to: '/student' }, { label: 'My reviews' }],
  '/student/studies': [
    HOME,
    { label: 'My dashboard', to: '/student' },
    { label: 'Studies and home' },
  ],
  '/design-system': [HOME, { label: 'Design system' }],
  '/states': [HOME, { label: 'System states' }],
  '/landlord': [LANDLORD, { label: 'Dashboard' }],
  '/landlord/properties': [LANDLORD, { label: 'My properties' }],
  '/landlord/inquiries': [LANDLORD, { label: 'Student inquiries' }],
  '/landlord/account': [LANDLORD, { label: 'Account & preferences' }],
  '/landlord/viewings': [LANDLORD, { label: 'House viewings' }],
  '/landlord/verification': [LANDLORD, { label: 'Identity check' }],
  '/landlord/reviews': [LANDLORD, { label: 'Reviews' }],
  '/landlord/analytics': [LANDLORD, { label: 'Listing performance' }],
  '/admin': [ADMIN, { label: 'Dashboard' }],
  '/admin/review': [ADMIN, { label: 'Listing review' }],
  '/admin/users': [ADMIN, { label: 'Users' }],
  '/admin/reports': [ADMIN, { label: 'Claims' }],
  '/admin/verifications': [ADMIN, { label: 'Identity checks' }],
  '/admin/reviews': [ADMIN, { label: 'Reviews' }],
  '/admin/activity': [ADMIN, { label: 'House viewings' }],
  '/admin/analytics': [ADMIN, { label: 'Analytics' }],
  '/admin/platform-report': [ADMIN, { label: 'Platform report' }],
  '/admin/audit-log': [ADMIN, { label: 'Audit log' }],
  '/admin/support': [ADMIN, { label: 'Support' }],
  '/admin/neighbourhoods': [ADMIN, { label: 'Neighbourhoods' }],
  '/admin/settings': [ADMIN, { label: 'Settings' }],
  '/admin/account': [ADMIN, { label: 'My account' }],
};

/** The path to a page, used to name it when it opens. `title` names the listing on property pages. */
export function crumbsFor(pathname: string, role?: Role, title = 'Property'): Crumb[] {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  if (path === '/help') return [workspaceRoot(role), { label: 'Help & support' }];
  if (path === '/notifications') return [workspaceRoot(role), { label: 'Notifications' }];
  if (path === '/my-reports') return [workspaceRoot(role), { label: 'My claims' }];
  const FIND: Crumb = { label: 'Find Housing', to: '/search' };
  const listing = path.match(/^\/properties\/([^/]+)(\/contact)?$/);
  if (listing) {
    const property = `/properties/${listing[1]}`;
    return listing[2]
      ? [HOME, FIND, { label: title, to: property }, { label: 'Contact landlord' }]
      : [HOME, FIND, { label: title }];
  }
  const wizardPage = path.match(/^\/landlord\/properties\/[^/]+\/(preview|submitted)$/);
  if (wizardPage) {
    return [LANDLORD, PROPERTIES, { label: wizardPage[1] === 'preview' ? 'Preview' : 'Submitted' }];
  }
  if (/^\/admin\/review\/[^/]+$/.test(path)) {
    return [ADMIN, { label: 'Listing review', to: '/admin/review' }, { label: title }];
  }
  if (/^\/admin\/support\/[^/]+$/.test(path)) {
    return [ADMIN, { label: 'Support', to: '/admin/support' }, { label: 'Message' }];
  }
  if (path === '/landlord/properties/new')
    return [LANDLORD, PROPERTIES, { label: 'Add accommodation' }];
  if (/^\/landlord\/properties\/[^/]+\/edit$/.test(path)) {
    return [LANDLORD, PROPERTIES, { label: 'Edit accommodation' }];
  }
  return STATIC_TRAILS[path] ?? [HOME, { label: 'Page not found' }];
}

export function pageLabel(pathname: string, role?: Role): string {
  return crumbsFor(pathname, role).at(-1)?.label ?? 'Home';
}

function isSharedWorkspacePage(pathname: string) {
  return pathname === '/help' || pathname === '/notifications' || pathname === '/my-reports';
}

/** Landlords and administrators work inside the sidebar layout on these pages. */
export function usesWorkspaceLayout(pathname: string, role?: Role): boolean {
  if (role === 'LANDLORD') {
    return /^\/landlord(\/|$)/.test(pathname) || isSharedWorkspacePage(pathname);
  }
  if (role === 'ADMIN') return /^\/admin(\/|$)/.test(pathname) || isSharedWorkspacePage(pathname);
  return false;
}

export const STUDENT_ITEMS: { to: string; label: string; icon: IconName }[] = [
  { to: '/student', label: 'Dashboard', icon: 'dash' },
  { to: '/account', label: 'Profile', icon: 'user' },
  { to: '/student/studies', label: 'Studies and home', icon: 'home' },
  { to: '/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/student/inquiries', label: 'My inquiries', icon: 'message' },
  { to: '/student/viewings', label: 'My viewings', icon: 'clock' },
  { to: '/student/roommates', label: 'Find a roommate', icon: 'users' },
  { to: '/saved', label: 'Saved properties', icon: 'heart' },
  { to: '/student/reviews', label: 'My reviews', icon: 'star' },
  { to: '/my-reports', label: 'My claims', icon: 'flag' },
];

export const LANDLORD_ITEMS: { to: string; label: string; icon: IconName }[] = [
  { to: '/landlord', label: 'Dashboard', icon: 'dash' },
  { to: '/landlord/properties', label: 'My Properties', icon: 'building' },
  { to: '/landlord/properties/new', label: 'Add Property', icon: 'plus' },
  { to: '/landlord/inquiries', label: 'Student Inquiries', icon: 'message' },
  { to: '/landlord/viewings', label: 'Viewings', icon: 'clock' },
  { to: '/landlord/reviews', label: 'Reviews', icon: 'star' },
  { to: '/landlord/analytics', label: 'Performance', icon: 'layers' },
  { to: '/landlord/verification', label: 'Identity check', icon: 'shieldcheck' },
  { to: '/notifications', label: 'Notifications', icon: 'bell' },
  { to: '/landlord/account', label: 'Account & Settings', icon: 'user' },
];

/** A signed-in student's own pages show the student sidebar. */
export function usesStudentSidebar(pathname: string, role?: Role): boolean {
  return role === 'STUDENT' && STUDENT_ITEMS.some(({ to }) => to === pathname);
}

const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];

export function showsFooter(pathname: string) {
  return !AUTH_PAGES.includes(pathname);
}

export type Audience = 'GUEST' | Role;
const ALL: Audience[] = ['GUEST', 'STUDENT', 'LANDLORD', 'ADMIN'];

export interface QuickFindPage {
  label: string;
  to: string;
  icon: IconName;
  audience: Audience[];
  keywords: string;
}

/** The value of `to` that opens the display panel instead of a page. */
export const DISPLAY_SETTINGS = '__display';

function page(
  label: string,
  to: string,
  icon: IconName,
  audience: Audience[],
  keywords: string,
): QuickFindPage {
  return { label, to, icon, audience, keywords };
}

export const QUICK_FIND_PAGES: QuickFindPage[] = [
  page('Home', '/', 'home', ALL, 'start landing'),
  page('Find Housing: search & filters', '/search', 'search', ALL, 'rooms accommodation rent'),
  page('Saved properties', '/saved', 'heart', ALL, 'favourites heart'),
  page('Compare properties', '/compare', 'compare', ALL, 'side by side'),
  page('Recently viewed & search history', '/history', 'clock', ALL, 'previous last'),
  page('My dashboard', '/student', 'dash', ['STUDENT'], 'inquiries messages'),
  page('My inquiries', '/student/inquiries', 'message', ['STUDENT'], 'messages landlord replies'),
  page('Account & preferences', '/account', 'user', ['STUDENT'], 'password profile settings'),
  page('Landlord dashboard', '/landlord', 'dash', ['LANDLORD'], 'summary'),
  page(
    'My properties',
    '/landlord/properties',
    'building',
    ['LANDLORD'],
    'listings availability occupied',
  ),
  page(
    'Add accommodation',
    '/landlord/properties/new',
    'plus',
    ['LANDLORD'],
    'new listing publish',
  ),
  page('Student inquiries', '/landlord/inquiries', 'message', ['LANDLORD'], 'messages reply'),
  page(
    'House viewings',
    '/landlord/viewings',
    'clock',
    ['LANDLORD'],
    'visits calendar times booking',
  ),
  page('Identity check', '/landlord/verification', 'shieldcheck', ['LANDLORD'], 'id documents'),
  page('Reviews of my listings', '/landlord/reviews', 'star', ['LANDLORD'], 'ratings'),
  page('Listing performance', '/landlord/analytics', 'layers', ['LANDLORD'], 'views statistics'),
  page('My viewings', '/student/viewings', 'clock', ['STUDENT'], 'visits booking'),
  page('Find a roommate', '/student/roommates', 'users', ['STUDENT'], 'share match'),
  page(
    'Studies and home',
    '/student/studies',
    'home',
    ['STUDENT'],
    'school programme year of study where I live rent',
  ),
  page('My reviews', '/student/reviews', 'star', ['STUDENT'], 'ratings'),
  page(
    'My claims',
    '/my-reports',
    'flag',
    ['STUDENT', 'LANDLORD', 'ADMIN'],
    'claims about listings',
  ),
  page(
    'Account & preferences',
    '/landlord/account',
    'user',
    ['LANDLORD'],
    'phone contact password',
  ),
  page('Admin dashboard', '/admin', 'dash', ['ADMIN'], 'summary'),
  page('Listing review', '/admin/review', 'shieldcheck', ['ADMIN'], 'approve reject pending'),
  page('User management', '/admin/users', 'users', ['ADMIN'], 'accounts suspend'),
  page(
    'Claims',
    '/admin/reports',
    'flag',
    ['ADMIN'],
    'claims reports properties complaints reviews',
  ),
  page('Identity checks', '/admin/verifications', 'shieldcheck', ['ADMIN'], 'landlord documents'),
  page('Review moderation', '/admin/reviews', 'star', ['ADMIN'], 'ratings hide'),
  page('House viewings', '/admin/activity', 'clock', ['ADMIN'], 'bookings visits'),
  page('Housing analytics', '/admin/analytics', 'layers', ['ADMIN'], 'statistics numbers'),
  page(
    'Platform report',
    '/admin/platform-report',
    'doc',
    ['ADMIN'],
    'export pdf excel students year of study where students live',
  ),
  page('Audit log', '/admin/audit-log', 'doc', ['ADMIN'], 'history actions'),
  page(
    'Neighbourhoods',
    '/admin/neighbourhoods',
    'pin',
    ['ADMIN'],
    'sectors areas places locations add remove',
  ),
  page('Support messages', '/admin/support', 'help', ['ADMIN'], 'help contact inbox reply'),
  page('My account', '/admin/account', 'user', ['ADMIN'], 'profile name email password change'),
  page(
    'Platform settings',
    '/admin/settings',
    'palette',
    ['ADMIN'],
    'announcement banner email phone',
  ),
  page(
    'Notifications',
    '/notifications',
    'bell',
    ['STUDENT', 'LANDLORD', 'ADMIN'],
    'alerts updates',
  ),
  page('Help & FAQ', '/help', 'help', ALL, 'support questions contact'),
  page('System states', '/states', 'layers', ALL, 'empty error loading toast examples'),
  page('Log in', '/login', 'user', ['GUEST'], 'sign in'),
  page('Create account', '/register', 'plus', ['GUEST'], 'sign up register'),
  page(
    'Display & audio settings',
    DISPLAY_SETTINGS,
    'palette',
    ALL,
    'font text size read aloud listen contrast',
  ),
];

export function searchQuickFind(query: string, role?: Role): QuickFindPage[] {
  const audience: Audience = role ?? 'GUEST';
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pages = QUICK_FIND_PAGES.filter(({ label, keywords, audience: allowed }) => {
    const text = `${label} ${keywords}`.toLowerCase();
    return allowed.includes(audience) && words.every((word) => text.includes(word));
  });
  return words.length ? pages : pages.slice(0, 8);
}
