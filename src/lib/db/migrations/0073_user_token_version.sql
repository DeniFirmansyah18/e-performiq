-- Tambah token_version pada users agar penonaktifan akun, perubahan peran,
-- dan reset sandi oleh SUPER_ADMIN langsung mencabut sesi JWT lama.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
