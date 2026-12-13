-- Native app devices (spec §12.3): FCM tokens stored as push subscriptions with platform android / ios.
ALTER TABLE "push_subscriptions" ADD COLUMN "platform" TEXT NOT NULL DEFAULT 'web';
