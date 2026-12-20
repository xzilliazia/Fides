insert into public.equipment (asset_code, name, category, description, status)
values
  ('DEMO-FIDES-001', 'Mikroskop Binokuler', 'Biologi', 'Data demo Fides; bukan aset nyata.', 'available'),
  ('DEMO-FIDES-002', 'Multimeter Digital', 'Elektronika', 'Data demo Fides; bukan aset nyata.', 'available'),
  ('DEMO-FIDES-003', 'Osiloskop Digital', 'Elektronika', 'Data demo Fides; bukan aset nyata.', 'available'),
  ('DEMO-FIDES-004', 'Power Supply DC', 'Elektronika', 'Data demo Fides; bukan aset nyata.', 'available'),
  ('DEMO-FIDES-005', 'Neraca Digital', 'Kimia', 'Data demo Fides; bukan aset nyata.', 'available')
on conflict (asset_code) do nothing;
