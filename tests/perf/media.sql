-- One Cloudinary photo used by a published story, so image addresses can be measured. The account is made up: the site
-- only signs an address and redirects, and nothing follows it.
insert into records (key, kind, position, data, updated_at, created_at)
values ('media:cl-00000000-0000-4000-8000-000000000001', 'media', 0,
  '{"id":"cl-00000000-0000-4000-8000-000000000001","kind":"image","title":"Perf","src":"/img/cl-00000000-0000-4000-8000-000000000001/w1200","thumb":"/img/cl-00000000-0000-4000-8000-000000000001/w480","alt":"","caption":"","credit":"","width":1600,"height":1000,"sizeKb":200,"format":"JPG","uploadedAt":"2026-12-22T00:00:00.000Z","usedIn":[],"provider":"cloudinary","cloud":{"publicId":"tnn/preview/cl-00000000-0000-4000-8000-000000000001","version":1}}',
  now(), now());
update records set data = jsonb_set(data::jsonb, '{image,src}', '"/img/cl-00000000-0000-4000-8000-000000000001/w1200"'), updated_at = now()
where key = (select key from records where kind = 'article' and data::jsonb #>> '{versions,en,status}' = 'published' order by key limit 1);
