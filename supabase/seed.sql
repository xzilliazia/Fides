-- Idempotent seed data for the Fides laboratory equipment catalog.
insert into public.equipment (asset_code, name, category, description, image_url, status)
values
  (
    'FIDES-NET-001',
    'MikroTik RouterBoard hEX',
    'Jaringan',
    'Router 5-port Gigabit Ethernet untuk praktikum jaringan dan konfigurasi routing.',
    'https://images.pexels.com/photos/4218546/pexels-photo-4218546.jpeg?auto=compress&cs=tinysrgb&w=600',
    'available'
  ),
  (
    'FIDES-PWR-001',
    'Charger Laptop USB-C 65W',
    'Daya & Kabel',
    'Adaptor daya USB-C 65W kompatibel untuk laptop praktikum dan presentasi.',
    'https://plus.unsplash.com/premium_photo-1681702178635-52b7725c440a?fm=jpg&q=80&w=600&auto=format&fit=crop',
    'available'
  ),
  (
    'FIDES-PWR-002',
    'Charger HP Fast Charging USB-C',
    'Daya & Kabel',
    'Adaptor pengisi daya cepat 25W lengkap dengan kabel USB-C untuk pengujian perangkat mobile.',
    'https://images.pexels.com/photos/35921904/pexels-photo-35921904/free-photo-of-efficient-white-dual-port-charger-on-wood-surface.jpeg?auto=compress&cs=tinysrgb&w=600',
    'available'
  ),
  (
    'FIDES-PER-001',
    'Mouse Optik USB',
    'Periferal',
    'Mouse optik kabel USB ergonomis untuk komputer laboratorium.',
    'https://images.pexels.com/photos/20510003/pexels-photo-20510003/free-photo-of-mouse-in-a-studio.jpeg?auto=compress&cs=tinysrgb&w=600',
    'available'
  ),
  (
    'FIDES-PER-002',
    'Keyboard USB Standar Lab',
    'Periferal',
    'Keyboard kabel USB ukuran penuh untuk praktikum pemrograman dan jaringan.',
    'https://plus.unsplash.com/premium_photo-1683543124615-fb42e42c6201?fm=jpg&q=80&w=600&auto=format&fit=crop',
    'available'
  ),
  (
    'FIDES-NET-002',
    'Kabel LAN UTP Cat6 (5m)',
    'Jaringan',
    'Kabel patch Ethernet Cat6 panjang 5 meter dengan konektor RJ45 siap pakai.',
    'https://images.pexels.com/photos/2881228/pexels-photo-2881228.jpeg?auto=compress&cs=tinysrgb&w=600',
    'available'
  ),
  (
    'FIDES-DSP-001',
    'Kabel HDMI to HDMI (2m)',
    'Display',
    'Kabel HDMI 2 meter untuk menghubungkan laptop ke proyektor atau monitor lab.',
    'https://images.pexels.com/photos/4219867/pexels-photo-4219867.jpeg?auto=compress&cs=tinysrgb&w=600',
    'available'
  ),
  (
    'FIDES-STR-001',
    'Flashdisk USB 3.0 32GB',
    'Penyimpanan',
    'Media penyimpanan USB 3.0 kapasitas 32GB untuk transfer berkas praktikum.',
    'https://plus.unsplash.com/premium_photo-1726837308560-cb371e1cbb16?fm=jpg&q=80&w=600&auto=format&fit=crop',
    'available'
  )
on conflict (asset_code) do update set
  name = excluded.name,
  category = excluded.category,
  description = excluded.description,
  image_url = excluded.image_url;
