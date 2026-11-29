-- Qurilish rasmlari. Ilova bazaga data:image yozmaydi, faqat shu chelakdagi https manzilni saqlaydi.
-- Supabase Auth ishlatilmaydi, shuning uchun yuklash public. Kalitni yashirmang: chelak ochiq.
-- SQL Editor da bir marta ishga tushiring.

insert into storage.buckets (id, name, public)
values ('job-images', 'job-images', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "job-images public read" on storage.objects;
create policy "job-images public read"
on storage.objects for select
to public
using (bucket_id = 'job-images');

drop policy if exists "job-images public upload" on storage.objects;
create policy "job-images public upload"
on storage.objects for insert
to public
with check (bucket_id = 'job-images');

-- Yetkazib berish lentasi. Jadvalda created_at yo'q, vaqt body.postedAt ichida.
create index if not exists eg_delivery_orders_status_posted_idx
  on public.eg_delivery_orders (status, ((body->>'postedAt')::bigint) desc);

create index if not exists eg_delivery_orders_sender_posted_idx
  on public.eg_delivery_orders (sender_id, ((body->>'postedAt')::bigint) desc);
