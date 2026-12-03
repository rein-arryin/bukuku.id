{ pkgs ? import <nixpkgs> {} }:

let
  engines = pkgs.prisma-engines_6;
in
pkgs.mkShell {
  buildInputs = [
    pkgs.nodejs
    pkgs.openssl
    pkgs.postgresql
    engines
  ];

  shellHook = ''
    export PRISMA_SCHEMA_ENGINE_BINARY="${engines}/bin/schema-engine"
    export PRISMA_QUERY_ENGINE_BINARY="${engines}/bin/query-engine"
    export PRISMA_QUERY_ENGINE_LIBRARY="${engines}/lib/libquery_engine.node"
    export PRISMA_FMT_BINARY="${engines}/bin/prisma-fmt"
    export OPENSSL_CONF="${pkgs.openssl.out}/etc/ssl/openssl.cnf"
    export LD_LIBRARY_PATH="${pkgs.openssl.out}/lib:$LD_LIBRARY_PATH"

    export PGDATA="$PWD/.postgres"
    export PGHOST="$PWD/.postgres"
    if [ ! -d "$PGDATA" ]; then
      initdb -U postgres --auth=trust --no-locale --encoding=UTF8
    fi
    if ! pg_ctl status > /dev/null; then
      pg_ctl -o "-k $PGHOST -p 5432" -l "$PGDATA/postgres.log" start
      createdb -h localhost -p 5432 -U postgres bukuku 2>/dev/null || true
    fi
  '';
}

