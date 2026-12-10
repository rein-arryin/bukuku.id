{ pkgs ? import <nixpkgs> { } }:

let
  # Versi Node mengikuti syarat Next.js 16 (butuh Node >= 20.9).
  nodejs = pkgs.nodejs_22;

  # PostgreSQL lokal untuk development (DATABASE_URL/DIRECT_URL di .env).
  postgresql = pkgs.postgresql_16;

  # Prisma 6.19.3 di package.json. Engine dari nixpkgs harus versi yang sama
  # supaya tidak gagal saat `prisma generate` / `prisma db push` di NixOS.
  prismaEngines = pkgs.prisma-engines_6 or pkgs.prisma-engines;

  dbName = "bukuku";
  dbPort = "5432";
in
pkgs.mkShell {
  name = "bukuku-id-dev";

  packages = [
    nodejs
    postgresql
    prismaEngines

    # Penunjang umum untuk development Node.js.
    pkgs.git
    pkgs.openssl
    pkgs.pkg-config
    pkgs.gnumake
    pkgs.python3
    pkgs.stdenv.cc.cc.lib
  ];

  # Arahkan Prisma ke engine bawaan nixpkgs (bukan engine unduhan npm yang
  # biasanya tidak bisa dijalankan di NixOS karena masalah dynamic linker).
  PRISMA_SCHEMA_ENGINE_BINARY = "${prismaEngines}/bin/schema-engine";
  PRISMA_QUERY_ENGINE_BINARY = "${prismaEngines}/bin/query-engine";
  PRISMA_QUERY_ENGINE_LIBRARY = "${prismaEngines}/lib/libquery_engine.node";
  PRISMA_FMT_BINARY = "${prismaEngines}/bin/prisma-fmt";

  PRISMA_HIDE_UPDATE_MESSAGE = "1";
  NEXT_TELEMETRY_DISABLED = "1";

  shellHook = ''
    # ------------------------------------------------------------------
    # Environment default (bisa ditimpa dengan export sebelum nix-shell)
    # ------------------------------------------------------------------
    export PGDATA="''${PGDATA:-$PWD/.nix-postgres/data}"
    export PGHOST="''${PGHOST:-127.0.0.1}"
    export PGPORT="''${PGPORT:-${dbPort}}"
    export PGUSER="''${PGUSER:-$(id -un)}"
    export PGDATABASE="''${PGDATABASE:-${dbName}}"

    # Bila .env/.env.local sudah ada, biarkan file itu yang menjadi sumber
    # konfigurasi (Prisma & Next.js membacanya otomatis). Jika belum ada,
    # pakai PostgreSQL lokal agar langsung bisa `npm run db:push`.
    if [ ! -f "$PWD/.env" ] && [ ! -f "$PWD/.env.local" ]; then
      export DATABASE_URL="''${DATABASE_URL:-postgresql://$PGUSER@$PGHOST:$PGPORT/$PGDATABASE?schema=public}"
      export DIRECT_URL="''${DIRECT_URL:-$DATABASE_URL}"
      export JWT_SECRET="''${JWT_SECRET:-dev-secret-bukuku-id-minimal-32-karakter}"
      export COOKIE_SECURE="''${COOKIE_SECURE:-false}"
    fi

    # ------------------------------------------------------------------
    # Helper PostgreSQL lokal (cluster terpisah di .nix-postgres/)
    # ------------------------------------------------------------------
    pg-init() {
      if [ -s "$PGDATA/PG_VERSION" ]; then
        echo "Cluster PostgreSQL sudah ada di $PGDATA"
        return 0
      fi
      mkdir -p "$(dirname "$PGDATA")"
      initdb --pgdata="$PGDATA" --username="$PGUSER" --auth=trust \
        --encoding=UTF8 --no-locale
    }

    pg-start() {
      pg-init || return 1
      if pg_ctl --pgdata="$PGDATA" status >/dev/null 2>&1; then
        echo "PostgreSQL sudah berjalan di port $PGPORT."
        return 0
      fi
      pg_ctl --pgdata="$PGDATA" --log="$PGDATA/postgres.log" \
        --options="-p $PGPORT -k /tmp" start
    }

    pg-stop() {
      pg_ctl --pgdata="$PGDATA" stop --mode=fast
    }

    pg-status() {
      pg_ctl --pgdata="$PGDATA" status
    }

    # Init + start + buat database kosong bila belum ada.
    pg-ready() {
      pg-start || return 1
      if ! psql -d postgres -tAc \
        "SELECT 1 FROM pg_database WHERE datname='${dbName}'" | grep -q 1; then
        createdb "${dbName}"
        echo "Database '${dbName}' dibuat."
      fi
      echo "Database siap dipakai. DATABASE_URL: ''${DATABASE_URL:-<lihat .env/.env.local>}"
    }

    # ------------------------------------------------------------------
    # Info shell
    # ------------------------------------------------------------------
    echo ""
    echo "BukuKu.id development shell"
    echo "  Node.js   : $(node --version)"
    echo "  npm       : $(npm --version)"
    echo "  PostgreSQL: $(postgres --version)"
    echo ""
    echo "Langkah pertama:"
    echo "  1. npm install"
    echo "  2. pg-ready          # init + start PostgreSQL lokal di .nix-postgres/"
    echo "  3. npm run db:push   # sinkronkan prisma/schema.prisma"
    echo "  4. npm run db:seed   # data demo (password: password123)"
    echo "  5. npm run dev       # http://localhost:3000"
    echo ""
    echo "Perintah DB: pg-start | pg-stop | pg-status | pg-ready"
    echo "Catatan: bila .env/.env.local ada, konfigurasi file itulah yang dipakai."
    echo "         bila tidak ada, shell memakai PostgreSQL lokal (.nix-postgres/)."
    echo ""
  '';
}
