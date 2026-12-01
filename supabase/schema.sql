-- kitapbul topluluk veritabanı şeması (Supabase projesi: kitapbul)
-- Bu dosya kayıt amaçlıdır; şema canlı projeye uygulanmıştır.

create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 200),
  author text check (author is null or char_length(author) <= 150),
  description text check (description is null or char_length(description) <= 2000),
  cover_url text check (cover_url is null or cover_url ~* '^https://'),
  pdf_url text not null check (pdf_url ~* '^https?://' and char_length(pdf_url) <= 1000),
  source_url text check (source_url is null or (source_url ~* '^https?://' and char_length(source_url) <= 1000)),
  category text not null default 'diger' check (category in ('edebiyat','bilim','tarih','felsefe','din','cocuk','egitim','teknoloji','sanat','saglik','ekonomi','diger')),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  language text not null default 'tr' check (char_length(language) between 2 and 5),
  year int check (year is null or year between 0 and 2100),
  license text not null check (license in ('kamu-mali','cc0','cc-by','cc-by-sa','cc-by-nc','cc-by-nc-sa','kendi-eserim','acik-erisim')),
  submitter_name text check (submitter_name is null or char_length(submitter_name) <= 60),
  file_size bigint check (file_size is null or file_size between 0 and 2147483647000),
  status text not null default 'active' check (status in ('active','hidden')),
  report_count int not null default 0,
  created_at timestamptz not null default now()
);
create index books_created_idx on public.books (created_at desc);
create index books_category_idx on public.books (category);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade,
  target_ref text check (target_ref is null or char_length(target_ref) <= 1000),
  kind text not null check (kind in ('bozuk-link','telif-dmca','yanlis-bilgi','diger')),
  message text check (message is null or char_length(message) <= 3000),
  contact_email text check (contact_email is null or char_length(contact_email) <= 200),
  created_at timestamptz not null default now()
);

alter table public.books enable row level security;
alter table public.reports enable row level security;

create policy "aktif kitaplar herkese acik" on public.books for select to anon, authenticated using (status = 'active');
create policy "herkes kitap ekleyebilir" on public.books for insert to anon, authenticated with check (status = 'active' and report_count = 0);
create policy "herkes bildirim gonderebilir" on public.reports for insert to anon, authenticated with check (true);

revoke all on public.books from anon, authenticated;
revoke all on public.reports from anon, authenticated;
grant select on public.books to anon, authenticated;
grant insert (title, author, description, cover_url, pdf_url, source_url, category, tags, language, year, license, submitter_name, file_size) on public.books to anon, authenticated;
grant insert (book_id, target_ref, kind, message, contact_email) on public.reports to anon, authenticated;

-- Bildirim gelince sayaç artar; 3 bildirimde (telif için 2) kayıt otomatik gizlenir
create or replace function public.on_report_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.book_id is not null then
    update public.books
      set report_count = report_count + 1,
          status = case
            when new.kind = 'telif-dmca' and report_count + 1 >= 2 then 'hidden'
            when report_count + 1 >= 3 then 'hidden'
            else status end
      where id = new.book_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.on_report_insert() from public, anon, authenticated;

create trigger reports_after_insert after insert on public.reports
for each row execute function public.on_report_insert();
