-- ProBazar yozuvlari. Express Go jadvalariga aralashmaydi.
create table if not exists pb_records (
  collection text not null,
  id text not null,
  body jsonb not null,
  primary key (collection, id)
);

create index if not exists pb_records_collection_idx on pb_records (collection);
