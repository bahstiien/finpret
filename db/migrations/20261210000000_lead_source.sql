-- Prospects ajoutés par l'agent de prospection (API /api/prospects) : pas de formulaire, donc pas de case de consentement.
alter table public.association_leads
  add column source text not null default 'form' check (source in ('form', 'outreach'));
alter table public.association_leads drop constraint association_leads_consent_check;
alter table public.association_leads add constraint association_leads_consent_check check (consent or source = 'outreach');
