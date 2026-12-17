-- =====================================================================
-- Carnet d'Assiette — schéma Supabase (offre gratuite)
-- À exécuter une seule fois dans : Supabase > SQL Editor > New query.
--
-- Principes (voir le cahier des charges) :
--  * chaque table garde quelques colonnes typées utiles aux droits d'accès,
--    et une colonne « contenu » (JSON) pour le reste : schéma simple et portable ;
--  * identifiants générés par l'application (UUID) ;
--  * suppressions « douces » (deleted_at) pour que la synchronisation les propage ;
--  * srv_updated_at, posé par le serveur, sert de curseur de synchronisation ;
--  * Row Level Security partout : un membre ne voit que son foyer,
--    et les profils adultes restent privés sauf partage explicite.
-- =====================================================================

-- gen_random_uuid() est intégrée à Postgres : aucune extension n'est nécessaire.

-- ---------- Foyers et membres ----------
create table if not exists public.foyers (
  id uuid primary key,
  nom text not null default 'Notre foyer',
  code_invitation text unique,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz,
  srv_updated_at timestamptz not null default now()
);

create table if not exists public.membres (
  user_id uuid not null references auth.users(id) on delete cascade,
  foyer_id uuid not null references public.foyers(id) on delete cascade,
  role text not null default 'adulte',
  created_at timestamptz not null default now(),
  primary key (user_id, foyer_id)
);

-- ---------- Tables de données ----------
create table if not exists public.profils (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  type text not null default 'adulte_equilibre', proprietaire uuid, partage boolean not null default false,
  contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.aliments (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  code_barres text, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.repas_types (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  profil_id uuid not null, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.saisies (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  profil_id uuid not null, date date not null, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.activites (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  profil_id uuid not null, date date not null, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.pesees (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  profil_id uuid not null, date date not null, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.params_algo (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.modeles_ia (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.journal_ia (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  auteur uuid, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);
create table if not exists public.pistes (
  id uuid primary key, foyer_id uuid not null references public.foyers(id) on delete cascade,
  profil_id uuid not null, contenu jsonb not null default '{}'::jsonb,
  created_at timestamptz, updated_at timestamptz, deleted_at timestamptz, srv_updated_at timestamptz not null default now()
);

-- ---------- Curseur de synchronisation ----------
create or replace function public.maj_srv_updated_at() returns trigger language plpgsql as $$
begin new.srv_updated_at := clock_timestamp(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['foyers','profils','aliments','repas_types','saisies','activites','pesees','params_algo','modeles_ia','journal_ia','pistes'] loop
    execute format('drop trigger if exists trg_srv on public.%I', t);
    execute format('create trigger trg_srv before insert or update on public.%I for each row execute function public.maj_srv_updated_at()', t);
    execute format('create index if not exists %I on public.%I (srv_updated_at)', t || '_srv_idx', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
create index if not exists saisies_profil_date_idx on public.saisies (profil_id, date);
alter table public.membres enable row level security;

-- ---------- Fonctions d'accès ----------
create or replace function public.est_membre(fid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.membres m where m.foyer_id = fid and m.user_id = auth.uid());
$$;

create or replace function public.peut_voir_profil(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profils p
    where p.id = pid and public.est_membre(p.foyer_id)
      and (p.type = 'enfant' or p.partage or p.proprietaire is null or p.proprietaire = auth.uid())
  );
$$;

-- Création d'un foyer (l'identifiant vient de l'application) et rattachement du créateur.
create or replace function public.creer_foyer(p_id uuid, p_nom text) returns public.foyers
language plpgsql security definer set search_path = public as $$
declare f public.foyers;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into f from public.foyers where id = p_id;
  if found then
    if not public.est_membre(p_id) then raise exception 'Ce foyer existe déjà'; end if;
    return f;
  end if;
  insert into public.foyers (id, nom, code_invitation, created_at, updated_at)
  values (p_id, coalesce(nullif(trim(p_nom), ''), 'Notre foyer'), upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), now(), now())
  returning * into f;
  insert into public.membres (user_id, foyer_id) values (auth.uid(), p_id);
  return f;
end $$;

-- Rejoindre un foyer existant avec son code d'invitation.
create or replace function public.rejoindre_foyer(p_code text) returns public.foyers
language plpgsql security definer set search_path = public as $$
declare f public.foyers;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select * into f from public.foyers where code_invitation = upper(trim(p_code)) and deleted_at is null;
  if not found then raise exception 'Code inconnu'; end if;
  insert into public.membres (user_id, foyer_id) values (auth.uid(), f.id) on conflict do nothing;
  return f;
end $$;

-- Place occupée, pour l'écran « Santé de l'installation ».
create or replace function public.sante_installation() returns json
language sql stable security definer set search_path = public, storage as $$
  select json_build_object(
    'base_octets', pg_database_size(current_database()),
    'fichiers_octets', coalesce((select sum((metadata->>'size')::bigint) from storage.objects where bucket_id = 'photos'), 0)
  );
$$;

revoke execute on function public.creer_foyer(uuid, text), public.rejoindre_foyer(text), public.sante_installation() from anon;

-- ---------- Règles d'accès (RLS) ----------
drop policy if exists membres_lecture on public.membres;
create policy membres_lecture on public.membres for select to authenticated using (user_id = auth.uid());

drop policy if exists foyers_lecture on public.foyers;
drop policy if exists foyers_maj on public.foyers;
create policy foyers_lecture on public.foyers for select to authenticated using (public.est_membre(id));
create policy foyers_maj on public.foyers for update to authenticated using (public.est_membre(id)) with check (public.est_membre(id));

drop policy if exists profils_lecture on public.profils;
drop policy if exists profils_ajout on public.profils;
drop policy if exists profils_maj on public.profils;
create policy profils_lecture on public.profils for select to authenticated
  using (public.est_membre(foyer_id) and (type = 'enfant' or partage or proprietaire is null or proprietaire = auth.uid()));
create policy profils_ajout on public.profils for insert to authenticated
  with check (public.est_membre(foyer_id) and (type = 'enfant' or proprietaire is null or proprietaire = auth.uid()));
create policy profils_maj on public.profils for update to authenticated
  using (public.est_membre(foyer_id) and (type = 'enfant' or partage or proprietaire is null or proprietaire = auth.uid()))
  with check (public.est_membre(foyer_id));

-- Tables rattachées à un profil
do $$ declare t text; begin
  foreach t in array array['repas_types','saisies','activites','pesees','pistes'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('drop policy if exists %I on public.%I', t || '_maj', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.est_membre(foyer_id) and public.peut_voir_profil(profil_id))', t || '_lecture', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.est_membre(foyer_id) and public.peut_voir_profil(profil_id))', t || '_ajout', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.est_membre(foyer_id) and public.peut_voir_profil(profil_id)) with check (public.est_membre(foyer_id) and public.peut_voir_profil(profil_id))', t || '_maj', t);
  end loop;
end $$;

-- Tables du foyer
do $$ declare t text; begin
  foreach t in array array['aliments','params_algo','modeles_ia'] loop
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('drop policy if exists %I on public.%I', t || '_maj', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.est_membre(foyer_id))', t || '_lecture', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.est_membre(foyer_id))', t || '_ajout', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.est_membre(foyer_id)) with check (public.est_membre(foyer_id))', t || '_maj', t);
  end loop;
end $$;

-- Journal IA : visible par son auteur
drop policy if exists journal_lecture on public.journal_ia;
drop policy if exists journal_ajout on public.journal_ia;
drop policy if exists journal_maj on public.journal_ia;
create policy journal_lecture on public.journal_ia for select to authenticated using (public.est_membre(foyer_id) and (auteur is null or auteur = auth.uid()));
create policy journal_ajout on public.journal_ia for insert to authenticated with check (public.est_membre(foyer_id) and (auteur is null or auteur = auth.uid()));
create policy journal_maj on public.journal_ia for update to authenticated using (public.est_membre(foyer_id) and (auteur is null or auteur = auth.uid())) with check (public.est_membre(foyer_id));

-- ---------- Temps réel ----------
do $$ declare t text; begin
  foreach t in array array['foyers','profils','aliments','repas_types','saisies','activites','pesees','params_algo','modeles_ia','journal_ia','pistes'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- ---------- Photos (stockage privé, 2 Mo maximum par fichier) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists photos_lecture on storage.objects;
drop policy if exists photos_ajout on storage.objects;
drop policy if exists photos_maj on storage.objects;
create policy photos_lecture on storage.objects for select to authenticated
  using (bucket_id = 'photos' and public.est_membre(((storage.foldername(name))[1])::uuid));
create policy photos_ajout on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.est_membre(((storage.foldername(name))[1])::uuid));
create policy photos_maj on storage.objects for update to authenticated
  using (bucket_id = 'photos' and public.est_membre(((storage.foldername(name))[1])::uuid));

-- ---------- Accès de la Data API ----------
-- Les projets récents n'exposent plus automatiquement les nouvelles tables : on accorde
-- explicitement l'accès aux comptes connectés. Les règles RLS ci-dessus restent la protection.
grant usage on schema public to authenticated;
grant select, insert, update on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
