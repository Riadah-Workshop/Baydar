-- Animal identification: how each animal is marked, and its electronic number (RFID ear tag, bolus or
-- microchip, ISO 11784 15 digits: 3-digit country code + 12-digit number). In Saudi Arabia every camel must
-- carry an official microchip; its number is kept here so the farmer can find the camel by it.

alter table public.animals
  add column if not exists id_method text not null default 'ear_tag'
    check (id_method in ('ear_tag', 'ear_tag_rfid', 'bolus', 'microchip', 'collar', 'brand', 'none')),
  add column if not exists eid text check (eid ~ '^[0-9]{15}$'),
  add column if not exists tag_color text check (char_length(tag_color) <= 20);

-- The same electronic number cannot be on two of one owner's animals.
create unique index if not exists animals_owner_eid on public.animals (owner_id, eid) where eid is not null;
