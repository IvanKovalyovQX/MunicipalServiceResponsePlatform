# Not the Debian package: its version 2.53 can give an object the ID of another one, because it
# compares only a part of the hash of a text (fixed by felt/tippecanoe#239).
FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
  ca-certificates g++ git libsqlite3-dev make zlib1g-dev
RUN git clone --depth 1 --branch 2.79.0 https://github.com/felt/tippecanoe.git /src \
  && test "$(git -C /src rev-parse HEAD)" = "68ab8dcc229f95b8b25877697d5e8d66783af503"
RUN make -C /src -j4 && make -C /src install

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends libsqlite3-0 libstdc++6 zlib1g \
  && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/bin/tippecanoe /usr/local/bin/tippecanoe-decode /usr/local/bin/
WORKDIR /data
