# Converts photos and videos of residents. One container per file, always without a network
# (services/media-service, ContainerTools). FFmpeg is built with x264, so it is under the GPL.
FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
RUN apt-get update && apt-get install -y --no-install-recommends \
  ffmpeg libheif-plugin-libde265 libvips-tools \
  && rm -rf /var/lib/apt/lists/*
# No loader that libvips itself calls unsafe for unknown input, and no temporary copy on disk.
ENV VIPS_BLOCK_UNTRUSTED=1 VIPS_DISC_THRESHOLD=4g HOME=/tmp
USER 65534:65534
