# The backup container: Node to run container/*.ts, and Postgres 18, both the
# client tools (pg_dump, pg_restore, psql) and the server, for the scratch
# copy each backup is restored into. Postgres's own apt repository, for the
# newest Postgres 18.
#
# pg_dump must be as new as the live database, minor version included: 18.7
# added an internal column option, pg_attver, which an older pg_dump dumps
# and an older server can't restore. Docker keeps this step's layer from the
# last build, however old, so POSTGRES_AT_LEAST is the live database's
# version: raising it rebuilds the step, and the build fails if apt gives an
# older one.
FROM node:24.22.3-bookworm-slim

ARG POSTGRES_AT_LEAST=18.7

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates postgresql-common \
  && /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y \
  && sed -i "s/^#\?create_main_cluster.*/create_main_cluster = false/" /etc/postgresql-common/createcluster.conf \
  && apt-get install -y --no-install-recommends postgresql-18 \
  && dpkg --compare-versions "$(dpkg-query --showformat='${Version}' --show postgresql-18)" ge "$POSTGRES_AT_LEAST" \
  && rm -rf /var/lib/apt/lists/*

ENV PATH=/usr/lib/postgresql/18/bin:$PATH

WORKDIR /app
RUN echo '{"type": "module"}' > package.json
# COPY keeps each file's mode from the checkout, which may not let others
# read it, and the node user below must.
COPY --chmod=644 container/backup.ts container/messages.ts container/server.ts container/main.ts container/restore-sequences.sql ./

# Postgres won't run as root.
USER node
EXPOSE 8080
CMD ["node", "main.ts"]
