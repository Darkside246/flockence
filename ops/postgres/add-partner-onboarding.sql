-- AgriData Studio: partner accounts with no farm (emailed one-time links, verified work domains), their sessions and
-- events, and saved Studio dashboards (shareable with a partner organisation).
-- Server-wide tables: no farm data. Farm sessions get no grants on them; the Studio reads them as the owner role.
-- Additive only. Apply after add-official-and-partners.sql, with the approved database baseline and a verified backup.
-- Rollback (loses partner accounts, their sessions and saved dashboards):
--   DROP TABLE public."StudioDashboard", public."PartnerAuthEvent", public."PartnerSession", public."PartnerLink",
--              public."PartnerDomain", public."PartnerAccount";
BEGIN;
CREATE TABLE IF NOT EXISTS public."PartnerAccount" (
  "id" text NOT NULL,
  "partnerOrganisationId" text NOT NULL,
  "email" text NOT NULL,
  "name" text NOT NULL,
  "role" text NOT NULL DEFAULT 'VIEWER',
  "status" text NOT NULL DEFAULT 'INVITED',
  "joinedVia" text NOT NULL,
  "invitedBy" text,
  "decidedBy" text,
  "decidedAt" timestamp(3),
  "lastSignInAt" timestamp(3),
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "PartnerAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PartnerAccount_partnerOrganisationId_fkey" FOREIGN KEY ("partnerOrganisationId") REFERENCES public."PartnerOrganisation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PartnerAccount_email_key" ON public."PartnerAccount"("email");
CREATE INDEX IF NOT EXISTS "PartnerAccount_partnerOrganisationId_status_idx" ON public."PartnerAccount"("partnerOrganisationId", "status");

CREATE TABLE IF NOT EXISTS public."PartnerDomain" (
  "id" text NOT NULL,
  "partnerOrganisationId" text NOT NULL,
  "domain" text NOT NULL,
  "joinPolicy" text NOT NULL DEFAULT 'APPROVAL',
  "verifyToken" text NOT NULL,
  "verifiedAt" timestamp(3),
  "addedBy" text NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerDomain_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PartnerDomain_partnerOrganisationId_fkey" FOREIGN KEY ("partnerOrganisationId") REFERENCES public."PartnerOrganisation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PartnerDomain_domain_key" ON public."PartnerDomain"("domain");
CREATE INDEX IF NOT EXISTS "PartnerDomain_partnerOrganisationId_idx" ON public."PartnerDomain"("partnerOrganisationId");

CREATE TABLE IF NOT EXISTS public."PartnerLink" (
  "id" text NOT NULL,
  "tokenHash" text NOT NULL,
  "email" text NOT NULL,
  "purpose" text NOT NULL,
  "expiresAt" timestamp(3) NOT NULL,
  "usedAt" timestamp(3),
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PartnerLink_tokenHash_key" ON public."PartnerLink"("tokenHash");
CREATE INDEX IF NOT EXISTS "PartnerLink_email_createdAt_idx" ON public."PartnerLink"("email", "createdAt");

CREATE TABLE IF NOT EXISTS public."PartnerSession" (
  "id" text NOT NULL,
  "accountId" text NOT NULL,
  "tokenHash" text NOT NULL,
  "expiresAt" timestamp(3) NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PartnerSession_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES public."PartnerAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PartnerSession_tokenHash_key" ON public."PartnerSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "PartnerSession_accountId_idx" ON public."PartnerSession"("accountId");

CREATE TABLE IF NOT EXISTS public."PartnerAuthEvent" (
  "id" text NOT NULL,
  "partnerOrganisationId" text,
  "accountId" text,
  "action" text NOT NULL,
  "actor" text NOT NULL,
  "detail" text,
  "at" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartnerAuthEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "PartnerAuthEvent_at_idx" ON public."PartnerAuthEvent"("at");
CREATE INDEX IF NOT EXISTS "PartnerAuthEvent_partnerOrganisationId_at_idx" ON public."PartnerAuthEvent"("partnerOrganisationId", "at");

CREATE TABLE IF NOT EXISTS public."StudioDashboard" (
  "id" text NOT NULL,
  "ownerKey" text NOT NULL,
  "partnerOrganisationId" text,
  "name" text NOT NULL,
  "body" jsonb NOT NULL,
  "createdBy" text NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "StudioDashboard_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "StudioDashboard_ownerKey_idx" ON public."StudioDashboard"("ownerKey");
CREATE INDEX IF NOT EXISTS "StudioDashboard_partnerOrganisationId_idx" ON public."StudioDashboard"("partnerOrganisationId");
COMMIT;
