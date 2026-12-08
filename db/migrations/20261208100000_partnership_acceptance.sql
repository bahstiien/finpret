-- Contrat de partenariat accepté à l'inscription de l'association : date et version (preuve de l'acceptation, art. 2.3).
alter table public.associations
  add column partnership_accepted_at timestamptz,
  add column partnership_version text;
