import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import { env } from './env';
import { AppError, errorHandler } from './lib/errors';
import { googleVerifier, type GoogleVerifier } from './lib/google';
import { createMailer, type Mailer } from './lib/mailer';
import { localPrivateStorage, type PrivateStorage } from './lib/privateStorage';
import { localStorage, type Storage } from './lib/storage';
import { adminReportsRouter } from './routes/adminReports';
import { adminAnalyticsRouter, landlordAnalyticsRouter } from './routes/analytics';
import { systemReportRouter } from './routes/systemReport';
import { myReportsRouter } from './routes/myReports';
import {
  adminReviewsRouter,
  landlordReviewsRouter,
  myReviewsRouter,
  propertyReviewsRouter,
  reviewReportsRouter,
} from './routes/reviews';
import { roommatesRouter } from './routes/roommates';
import { adminVerificationRouter, landlordVerificationRouter } from './routes/verification';
import {
  adminViewingsRouter,
  landlordViewingsRouter,
  propertyViewingsRouter,
  studentViewingsRouter,
} from './routes/viewings';
import { adminRouter } from './routes/admin';
import { adminNeighbourhoodsRouter } from './routes/adminNeighbourhoods';
import { adminSupportRouter } from './routes/adminSupport';
import { areasRouter } from './routes/areas';
import { authRouter } from './routes/auth';
import { healthRouter } from './routes/health';
import { landlordRouter } from './routes/landlord';
import { locationsRouter } from './routes/locations';
import { meRouter } from './routes/me';
import { notificationsRouter } from './routes/notifications';
import { propertiesRouter } from './routes/properties';
import { searchRouter } from './routes/search';
import { settingsRouter } from './routes/settings';
import { studentRouter } from './routes/student';
import { studiesRouter } from './routes/studies';
import { supportRouter } from './routes/support';

const UPLOADS_DIR = fileURLToPath(new URL('../uploads', import.meta.url));
/** Identity documents and report evidence. Never served as static files. */
const PRIVATE_DIR = fileURLToPath(new URL('../private', import.meta.url));

interface AppOptions {
  mailer?: Mailer;
  storage?: Storage;
  privateStorage?: PrivateStorage;
  verifyGoogle?: GoogleVerifier;
}

export function createApp({
  mailer = createMailer(),
  storage = localStorage(UPLOADS_DIR),
  privateStorage = localPrivateStorage(PRIVATE_DIR),
  verifyGoogle = googleVerifier(),
}: AppOptions = {}) {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);
  app.use(express.json());
  app.use(cookieParser());

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter(mailer, verifyGoogle));
  app.use('/api/me', meRouter);
  // These come before studentRouter, which answers 403 to anyone who is not a student.
  app.use('/api/me/reports', myReportsRouter(privateStorage));
  app.use('/api/me/viewings', studentViewingsRouter());
  app.use('/api/me/reviews', myReviewsRouter());
  app.use('/api/me/studies', studiesRouter());
  app.use('/api/me', studentRouter);
  app.use('/api/properties', propertyViewingsRouter());
  app.use('/api/properties', propertyReviewsRouter());
  app.use('/api/properties', propertiesRouter());
  app.use('/api/reviews', reviewReportsRouter());
  app.use('/api/roommates', roommatesRouter(storage));
  app.use('/api/landlord/verification', landlordVerificationRouter(privateStorage));
  app.use('/api/landlord/viewings', landlordViewingsRouter());
  app.use('/api/landlord/reviews', landlordReviewsRouter());
  app.use('/api/landlord/analytics', landlordAnalyticsRouter());
  app.use('/api/landlord', landlordRouter(storage));
  app.use('/api/locations', locationsRouter);
  app.use('/api/areas', areasRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/admin/system-report', systemReportRouter());
  app.use('/api/admin', adminSupportRouter(mailer));
  app.use('/api/admin', adminNeighbourhoodsRouter());
  app.use('/api/admin', adminRouter());
  app.use('/api/admin', adminReportsRouter(privateStorage));
  app.use('/api/admin', adminVerificationRouter(privateStorage));
  app.use('/api/admin', adminViewingsRouter());
  app.use('/api/admin', adminReviewsRouter());
  app.use('/api/admin', adminAnalyticsRouter());
  app.use('/api/settings', settingsRouter);
  app.use('/api/support', supportRouter(mailer));
  app.use('/uploads', express.static(UPLOADS_DIR, { index: false }));

  app.use(() => {
    throw new AppError(404, 'NOT_FOUND', 'We could not find that page.');
  });

  app.use(errorHandler);

  return app;
}
